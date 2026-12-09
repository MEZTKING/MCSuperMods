/**
 * The Paper runtime's script host (ADR 0144 D3 and A6): it runs the Rules' generated scripts
 * ({@code msm/<ns>/script/rules/<book>.js}, the paths the index's {@code scripts} lists) on Rhino over Paper's published
 * API, with the sandbox, the time budget and the {@code require} rules of the Fabric runtime's host.
 *
 * <p>It implements the Rules profile ({@code packages/plugins/rules/api/rules-script-profile.json}) and nothing else of
 * the Script API; {@code RulesProfileContractTest} holds the two together. {@link dev.mcsupermods.paper.scripts.ScriptHost}
 * is the entry point: the plugin class starts it, stops it and hands it the runtime's own commands.
 *
 * <p>Four files are the Fabric runtime's, copied under a header line that names their source, with only the package
 * changed ({@code ScriptType}, {@code ScriptJson}, {@code ScriptTimeout}, {@code LiveTarget}; {@code engine-mod}'s
 * {@code dev.mcsupermods.runtime.scripting}); {@code CopiedHelpersTest} fails when a copy drifts from its source.
 */
package dev.mcsupermods.paper.scripts;
