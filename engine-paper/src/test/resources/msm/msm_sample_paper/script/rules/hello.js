// The rule script the shared index sample names (src/test/resources/index-sample.json), for the plugin class's tests:
// the handler of the command /hello's event, and a rule that listens for the signal command's word.
msm.actions.define('msm_sample_paper:rules/rules/hello/command_used', (e) => {
  msm.log.error(`hello ${e.player ? e.player.name : 'console'}`);
});
msm.events.on('command', (e) => {
  if (e.id !== 'msm_sample_paper:msm_signal') {
    return;
  }
  const word = e.args.signal;
  msm.log.error(`signal ${word}`);
  if (word === 'wait') {
    msm.schedule(20, () => {
      msm.log.error('waited');
    });
  }
});
