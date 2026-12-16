import type { Plugin } from '@msm/plugin-api';
import { builtInTargets, loadTarget, targetChoices } from '@msm/targets';
import { lazy, StrictMode, Suspense } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { PluginSuggestions } from './changeset/plugin-changeset';
import { RecoveryNoticeDialog } from './components/RecoveryNoticeDialog';
import { builtInPlugins } from './plugins/built-in';
import type { PluginRegistry } from './plugins/registry';
import { bridge, createBridgeFileSystem } from './session/bridge-fs';
import { recordInstallBackups } from './session/install-backups';
import { mcfunctionCheckerFromPlatform } from './session/mcfunction-problems';
import { ProjectSession } from './session/project-session';
import { useUiStore } from './store/ui-store';
import {
  connectPluginStudios,
  pluginStudioData,
  setPluginStudioData,
} from './studios/plugin/plugin-studio-host';
import { startLooks } from './themes/apply';
import './styles.css';

/** A plugin's dialog, opened by its command (B852), from a chunk of its own. */
const PluginDialogHost = lazy(() => import('./components/plugins/PluginDialogHost'));

const container = document.getElementById('root');
if (container === null) throw new Error('Missing #root element');

const msm = bridge();
// Headless smoke runs skip Monaco (see `MsmBridge.isSmoke`).
if (msm.isSmoke === true) window.msmNoMonaco = true;
// End-to-end runs may start every More options open (ADR 0130).
if (msm.moreOptionsOpen === true) window.msmMoreOptionsOpen = true;
// Settings > Looks (B848): the chosen look before the first paint.
startLooks();

/** After the first paint: the next frame, then the next task. */
function afterFirstPaint(): Promise<void> {
  return new Promise((resolve) => {
    requestAnimationFrame(() => setTimeout(resolve, 0));
  });
}

function start(root: HTMLElement): void {
  // Function sources are checked by the Spyglass service in main (ADR 0014), for the target
  // of the open project at call time.
  const files = createBridgeFileSystem(msm);
  const session: ProjectSession = new ProjectSession(
    // ADR 0102 D3: the install message names the world backup the install made.
    recordInstallBackups({ ...msm, fs: files }),
    {
      plugins: builtInPlugins,
      targets: builtInTargets,
      // An older version loads on first use (ADR 0158 A2): the picker lists every one.
      targetChoices,
      loadTarget,
      mcfunction: mcfunctionCheckerFromPlatform(msm.mcfunction, () => session.target.id),
      // Scripts are transpiled and checked by TypeScript in main (ADRs 0031 and 0032).
      scripting: msm.scripting,
    },
  );

  // What plugins' hooks suggest, waiting in Things to fix (B855: shared with the hooks).
  const pluginSuggestions = new PluginSuggestions();
  const reactRoot = createRoot(root);
  const render = (externalPlugins: readonly Plugin[], registry?: PluginRegistry): void => {
    reactRoot.render(
      <StrictMode>
        <App
          session={session}
          bridge={msm}
          externalPlugins={[...externalPlugins]}
          pluginRegistry={registry}
          pluginSuggestions={pluginSuggestions}
        />
        {/* B870: after main started this page again because it stopped. */}
        <RecoveryNoticeDialog bridge={msm} />
        {/* B852: a plugin's dialog, opened by its command. */}
        <Suspense fallback={null}>
          <PluginDialogHost />
        </Suspense>
      </StrictMode>,
    );
  };
  render([]);
  // Pack settings' Remove this credit goes through the session (ADR 0151 D13, B1253; lazy).
  void import('./bring-in/credit').then(({ setCreditSession }) => setCreditSession(session));

  // Safe mode shows the built-in look (B848), even before the plugins answer.
  const noThemes = (): void => {
    void import('./themes/connect').then(({ offerNoThemes }) => offerNoThemes());
  };
  void msm.plugins
    ?.safeMode?.()
    .then((info) => {
      if (info.on) noThemes();
    })
    .catch(() => undefined);

  // Third-party plugins (ADR 0035, ADR 0137 D7, B842) start after the first paint, from a
  // chunk of their own: the window shows at once, and each plugin joins when it is ready
  // (spike B840 S9: 0.2 to 0.4 s). The session takes them without a restart.
  void afterFirstPaint()
    .then(() => import('./plugins/registry'))
    .then(({ startPluginRegistry }) =>
      startPluginRegistry(msm, {
        builtIns: builtInPlugins,
        targets: builtInTargets.map((entry) => entry.target),
        session,
        projectFs: files,
        dialogs: msm.dialogs,
        apply: (registry) => {
          session.setExternalPlugins({
            plugins: registry.plugins,
            symbols: registry.symbols,
            status: registry,
          });
          render(registry.plugins, registry);
        },
      }),
    )
    .then((registry) => {
      // Settings > Plugins turns plugins on and off through the registry (B845), with or
      // without any plugin running.
      render(registry.plugins, registry);
      // Studio layouts and sections from the plugins' data (B850) follow the registry.
      connectPluginStudios(registry, session);
      // Live views of the plugins' kinds (B853, ADR 0137 D12), from a chunk of their own.
      void import('./liveviews/plugin-connect').then(({ connectPluginLiveViews }) =>
        connectPluginLiveViews(registry, session),
      );
      // Their coded Studios, sections, panels and dialogs (B852) reach the plugins.
      void import('./studios/plugin/connect-views').then(({ connectPluginViews }) =>
        connectPluginViews(
          registry,
          session,
          {
            get: pluginStudioData,
            set: setPluginStudioData,
            selectedId: () => useUiStore.getState().selectedId,
            selectedKind: () => useUiStore.getState().selectedKind,
            showPanels: () => useUiStore.getState().setRightDock('plugins'),
          },
          msm.plugins,
        ),
      );
      // Themes from the plugins' data (B848), after the host's contrast check.
      void import('./themes/connect').then(({ connectLooks }) => connectLooks(registry));
      // Home rows, Settings pages and the plugins' own words (B849): each request carries the
      // plugin's settings and language; Home shows the checked rows.
      void import('./plugins/settings-values').then(({ connectPluginSettings }) =>
        connectPluginSettings(registry, { schemas: () => session.schemas() }),
      );
      void import('./components/home/PluginRows').then(({ connectPluginHome }) =>
        connectPluginHome(registry),
      );
      // Hooks and export steps (B855): the session calls them; suggestions wait in Things to fix.
      void import('./plugins/hooks').then(({ connectPluginHooks }) => {
        // The inspector reads the hooks skipped and failed (B859).
        registry.inspectorSources.hookLog = connectPluginHooks(
          registry,
          session,
          pluginSuggestions,
        ).log;
      });
      // Dev mode (B859, ADR 0137 D11): its chunk loads only when a folder is loaded in it.
      void msm.plugins
        ?.devList?.()
        .then(async (folders) => {
          if (folders.length === 0) return;
          const { connectDevMode } = await import('./components/plugins/dev/connect');
          connectDevMode(registry, msm.plugins ?? {});
        })
        .catch(() => undefined);
      // Skills for the AI helper (B854): the running plugins' tools granted `ai:tools`, under
      // the caps; the host fills each request's settings and language.
      void import('./ai/plugin-ai-tools').then(({ connectPluginAiTools }) =>
        connectPluginAiTools(registry, () => ({
          target: session.target,
          settings: {},
          language: 'en',
        })),
      );
      // The daily look for plugin updates (B858): at most once a day, only with its switch on;
      // a version the catalogue recalled stops at once (nothing is removed).
      void import('./components/plugins/plugin-actions')
        .then(({ stopRecalled }) => stopRecalled(msm.plugins ?? {}, registry, registry.states))
        .catch(() => undefined);
      // A plugin can be off for one mod (B843): follow the open mod's folder.
      let root = session.snapshot.root;
      session.subscribe((snapshot) => {
        if (snapshot.root === root) return;
        root = snapshot.root;
        void registry.setProject(root);
      });
      void registry.setProject(session.snapshot.root);
    })
    .catch((error: unknown) => {
      console.error('Third-party plugins could not start:', error);
      noThemes();
    });
}

start(container);
