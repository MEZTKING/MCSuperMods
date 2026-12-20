/**
 * Problem codes reported by the export pipeline and the built-in exporters.
 *
 * @packageDocumentation
 */

export const ExportProblemCodes = {
  /** An output file path is not a safe relative POSIX path. The export is blocked. */
  unsafePath: 'export.unsafe-path',
  /** Two output files (lowered or asset) share a path. The export is blocked. */
  conflict: 'export.conflict',
  /** A project asset lies outside the folders the export passes through; it is not exported. */
  assetSkipped: 'export.asset-skipped',
  /** A project asset's bytes could not be read. The export is blocked. */
  assetReadFailed: 'export.asset-read-failed',
  /** An output file names a schema the schema index does not know. The export is blocked. */
  unknownSchema: 'export.unknown-schema',
  /** An output file with a schema holds bytes that are not UTF-8 JSON. The export is blocked. */
  invalidJson: 'export.invalid-json',
  /** Output files of layers the chosen exporter does not package were left out. */
  layerSkipped: 'export.layer-skipped',
  /** An output file uses a path the exporter reserves, such as `msm.export.json`. */
  reservedPath: 'export.reserved-path',
  /**
   * The injected `validateText` checker threw for an output file with a `language`. The
   * export is blocked.
   */
  textValidationFailed: 'export.text-validation-failed',
  /**
   * Output files carry a `language` but the request has no `validateText` checker, so their
   * text was not checked. One info per language; the export goes ahead.
   */
  languageUnchecked: 'export.language-unchecked',
  /**
   * An export step (ADR 0137 D2 `exportSteps`, B855) was left out whole: it changed a file its
   * own kinds did not make, added a file at a path already taken or unsafe, or answered with
   * something that is not files. Warning; the export goes on without the step's changes.
   */
  stepRefused: 'export.step-refused',
  /** An export step threw or did not answer in time; it was left out. Warning. */
  stepFailed: 'export.step-failed',
  /** Fabric content jar: the target has no Fabric facts (`Target.fabric`). Nothing is written. */
  noFabricTarget: 'export.no-fabric-target',
  /**
   * Fabric content jar: nesting the runtime was asked for but the host supplied no runtime
   * jar. Nothing is written.
   */
  runtimeMissing: 'export.runtime-missing',
  /**
   * Fabric content jar: the project's entities need GeckoLib, so it must be nested, but the
   * host supplied no GeckoLib jar. Nothing is written.
   */
  geckolibMissing: 'export.geckolib-missing',
  /**
   * Fabric content jar and Java project: an entity needs GeckoLib (in the jar: its
   * `msm:animated_model.renderer` is `geckolib`, ADR 0072 D5; in the eject: any entity) but
   * the target has no GeckoLib facts (`Target.geckolib`). Nothing is written.
   */
  noGeckolibTarget: 'export.no-geckolib-target',
  /**
   * Fabric content jar (ADR 0072 D5): an entity with renderer `auto` (or none) is exported
   * for a target without GeckoLib, so the runtime draws it with its vanilla renderer. Info,
   * one per entity; the export goes ahead without GeckoLib.
   */
  entityVanillaRenderer: 'export.entity-vanilla-renderer',
  /**
   * Java project (ADR 0072 D8): an entity with renderer `vanilla` is drawn with GeckoLib in
   * the ejected project, which has no vanilla renderer. Info, one per entity; the export goes
   * ahead.
   */
  ejectUsesGeckolib: 'export.eject-uses-geckolib',
  /** Fabric content jar: the layer-`msm` `fabric.mod.json` is not a JSON object. Nothing is written. */
  invalidModJson: 'export.invalid-mod-json',
  /**
   * Fabric content jar: a resource or data layer file outside `assets/` or `data/` (such as
   * `pack.mcmeta`) was left out.
   */
  outsideJarFolders: 'export.outside-jar-folders',
  /**
   * Fabric content jar: the project has scripts (`language: 'typescript'` files in the `msm`
   * layer) but the host supplied no `transpileScript`. Nothing is written.
   */
  transpilerMissing: 'export.transpiler-missing',
  /**
   * Fabric content jar: a script could not be transpiled (the transpiler threw or returned
   * no problem that explains the failure). Nothing is written. Problems the transpiler
   * returns keep their own codes.
   */
  scriptTranspileFailed: 'export.script-transpile-failed',
  /**
   * Java project: the target has no Java generator (`Target.loadJavaProject` or
   * `Target.javaProject`). Nothing is written.
   */
  noJavaProjectTarget: 'export.no-java-project-target',
  /**
   * Java project: the target's generator threw or could not be loaded, or a definition is not
   * a JSON object. Nothing is written.
   */
  javaGenerationFailed: 'export.java-generation-failed',
  /**
   * Java project: a script, or a definition event's `run_script` action, is left out of the
   * eject (ADR 0033 D1). One warning per script and per event; the export goes ahead.
   */
  scriptsNotEjected: 'export.scripts-not-ejected',
  /**
   * Java project: the host supplied no Gradle wrapper, so the project is written without
   * `gradlew` and the wrapper jar. Info; the export goes ahead.
   */
  gradleWrapperMissing: 'export.gradle-wrapper-missing',
  /**
   * Java project (ADR 0088 D10, ADR 0090 D14, ADR 0096 D6): a key bind, HUD element or vehicle
   * is left out of the eject, which has no client code or vehicle runtime; a script that listens
   * to the block placement or explosion event (`block.place`, `world.explosion`) needs the
   * runtime's Mixins, which are not ejected either. One warning per element and per such event of
   * a script; the export goes ahead.
   */
  notInEject: 'export.not-in-eject',
  /** The exporter threw while packaging. Some files may already have been written. */
  failed: 'export.failed',
  /**
   * Vanilla data pack (ADR 0066 D3): files naming ids or `#tags` only the Fabric mod jar
   * provides were left out. One warning per element.
   */
  modOnlyReference: 'export.mod-only-reference',
  /**
   * Vanilla data pack (ADR 0066 D5): functions naming ids or `#tags` only the Fabric mod jar
   * provides are kept; the game skips them. One warning per element.
   */
  modOnlyFunction: 'export.mod-only-function',
  /**
   * Vanilla packs (ADR 0096 D1, D2): a command or creative tab works only in the Fabric mod jar (a
   * data pack cannot add either), so a vanilla pack export leaves it out. Info, one per element;
   * made by `needsJarNotes` for the host to add to a vanilla pack export's report.
   */
  needsJar: 'export.needs-jar',
  /**
   * Paper plugin (ADR 0134 D1, B786): the target has no Paper facts (`Target.paper`), so no
   * Paper plugin can be built for it (Paper builds released versions only). Nothing is written.
   */
  noPaperTarget: 'export.no-paper-target',
  /**
   * Paper plugin (ADR 0134 D2): the host supplied no Paper runtime jar (`msm_paper`), or its
   * bytes are not a jar. Nothing is written. The app has plain words for this code (B788).
   */
  paperRuntimeMissing: 'export.paper.runtime-missing',
  /**
   * Paper plugin (ADR 0134 D4): something only MSM's Fabric mod can carry (a block, item, mob,
   * fluid, particle, vehicle, key, screen element, script or any other runtime definition, or a
   * data pack file naming one). One error per element; nothing is written, nothing is trimmed.
   */
  paperFabricOnly: 'export.paper.fabric-only',
  /**
   * Paper plugin (ADR 0144 A5): a rule that cannot run on a Paper server (its sidecar says
   * `paper: "left_out"`) is left out: it is in neither the Paper script nor the data pack's
   * functions. One warning a rule, with its sentence and what it needs; the export goes ahead.
   */
  paperRuleNeedsMod: 'export.paper.rule-needs-mod',
  /**
   * Paper plugin (ADR 0144 D6): how many rules run on the server, how many of them as data pack
   * functions and how many by the plugin. Info, one a jar with a rule that runs.
   */
  paperRulesRun: 'export.paper.rules-run',
  /**
   * Paper plugin (ADR 0144 D7, A7): the jar carries a rule script, and the host supplied no
   * Rhino jar (the script engine the Paper runtime runs it on), or its bytes are not a jar.
   * Nothing is written.
   */
  paperRhinoMissing: 'export.paper.rhino-missing',
  /**
   * Paper plugin (ADR 0134 D4): a plugin cannot carry resource pack files, so they were left out
   * (the warning gives the count). Warning; the export goes ahead.
   */
  paperResourcePackApart: 'export.paper.resource-pack-apart',
  /**
   * Paper plugin (ADR 0134 D4, B780 P8): a command has arguments of a type Paper has no native
   * form for; players' clients show them as plain arguments, checked by the server when the
   * command runs. One warning per command; the export goes ahead.
   */
  paperPlainArgument: 'export.paper.plain-argument',
  /**
   * NeoForge content jar (ADR 0159 D1, B1409): the target has no NeoForge build
   * (`Target.neoforge`, `Target.loadNeoForgeFacts`), or its facts could not be loaded, so no
   * NeoForge mod jar can be built for it. Nothing is written.
   */
  neoforgeNoTarget: 'export.neoforge.no-target',
  /**
   * NeoForge content jar (ADR 0159 D5): nesting the runtime was asked for but the host supplied
   * no NeoForge runtime jar. Nothing is written.
   */
  neoforgeRuntimeMissing: 'export.neoforge.runtime-missing',
  /**
   * NeoForge content jar (ADR 0159 D5): the mod id cannot be a NeoForge mod id (NeoForge takes
   * no "-", and reserves its own and the game's ids). Nothing is written.
   */
  neoforgeBadModId: 'export.neoforge.bad-mod-id',
  /**
   * NeoForge content jar (ADR 0159 D5): an element whose kind says NeoForge cannot carry it
   * (`ElementKind.neoforgeLeftOut`) is left out with the kind's sentence. Warning, one an
   * element; the export goes ahead.
   */
  neoforgeLeftOut: 'export.neoforge.left-out',
  /**
   * NeoForge content jar (ADR 0159 F13, answered in ADR 0163; FX14): a note in words on an element
   * the jar still carries whole (`ElementKind.neoforgeNote`), such as a liquid drawn with
   * Minecraft's own pictures on one NeoForge version. Info, one an element; nothing is left out
   * and the jar's files do not change.
   */
  neoforgeNote: 'export.neoforge.note',
  /**
   * Bedrock add-on (ADR 0155 D4, D8): the target gives no add-on facts or no measured tables
   * (`Target.loadBedrockAddonFacts`, `BedrockFacts.loadItemTables`), so no add-on can be made for
   * it. Raised by the host before the assembler runs. Nothing is written.
   */
  bedrockNoFacts: 'bedrock.no-facts',
  /**
   * Bedrock add-on: a part of the add-on (pictures, words, sounds, structures) threw while it was
   * written; what it writes is left out, each element named. Warning; the export goes ahead.
   */
  bedrockPartFailed: 'bedrock.part-failed',
  /**
   * Bedrock add-on: a lowering named a Bedrock file by a path that is not a plain relative path
   * inside its pack; the element is left out. Error, one an element; the export goes ahead.
   */
  bedrockUnsafePath: 'bedrock.unsafe-path',
  /**
   * Bedrock add-on: two parts of the add-on wrote one file of a pack; the first is kept. Warning.
   * (Two elements writing one file are both left out instead, with the reason
   * `identifier-clash`.)
   */
  bedrockPathConflict: 'bedrock.path-conflict',
  /**
   * Bedrock add-on (ADR 0155 D9): the project's pack picture could not be read, so both packs
   * carry MSM's own icon. Info.
   */
  bedrockIconUnreadable: 'bedrock.icon-unreadable',
  /**
   * Bedrock add-on: nothing of the project goes to Bedrock; the add-on holds only its two packs.
   * Warning; the report names why each element is left out.
   */
  bedrockNothingGoes: 'bedrock.nothing-goes',
} as const;

/** Any problem code reported by `@msm/exporters` itself (schema problems keep `schema.*`). */
export type ExportProblemCode = (typeof ExportProblemCodes)[keyof typeof ExportProblemCodes];
