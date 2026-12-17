// B1471 spike (run from app/e2e/ as a scratch spec, then removed): two app instances in one
// Playwright run, linked with no ICE servers, in the app's own window (its CSP and permission
// handlers). Run: xvfb-run -a pnpm exec playwright test -c e2e/playwright.config.ts <this file>.
import { writeFileSync } from 'node:fs';
import { expect, test } from 'playwright/test';
import { launchApp } from './fixtures';

declare global {
  interface Window {
    spikeLink?: { pc: RTCPeerConnection; ch?: RTCDataChannel };
  }
}

test('two instances link through the codes', async () => {
  const t0 = Date.now();
  const host = await launchApp();
  const guest = await launchApp();
  const launched = Date.now() - t0;
  try {
    const t1 = Date.now();
    const offer = await host.window.evaluate(async () => {
      const pc = new RTCPeerConnection();
      const ch = pc.createDataChannel('msm');
      window.spikeLink = { pc, ch };
      await pc.setLocalDescription(await pc.createOffer());
      await new Promise((r) => {
        pc.addEventListener('icecandidate', (e) => e.candidate && setTimeout(r, 300));
        setTimeout(r, 1500);
      });
      return pc.localDescription?.toJSON();
    });
    const answer = await guest.window.evaluate(async (offerDesc) => {
      const pc = new RTCPeerConnection();
      window.spikeLink = { pc };
      pc.addEventListener('datachannel', (e) => {
        if (window.spikeLink) window.spikeLink.ch = e.channel;
        e.channel.addEventListener('message', (m) => e.channel.send(m.data));
      });
      await pc.setRemoteDescription(offerDesc as RTCSessionDescriptionInit);
      await pc.setLocalDescription(await pc.createAnswer());
      await new Promise((r) => {
        pc.addEventListener('icecandidate', (e) => e.candidate && setTimeout(r, 300));
        setTimeout(r, 1500);
      });
      return pc.localDescription?.toJSON();
    }, offer);
    const result = await host.window.evaluate(async (answerDesc) => {
      const link = window.spikeLink as { pc: RTCPeerConnection; ch: RTCDataChannel };
      await link.pc.setRemoteDescription(answerDesc as RTCSessionDescriptionInit);
      await new Promise<void>((r) => (link.ch.readyState === 'open' ? r() : link.ch.addEventListener('open', () => r())));
      const samples: number[] = [];
      for (let i = 0; i < 50; i++) {
        const s = performance.now();
        await new Promise<void>((r) => {
          link.ch.addEventListener('message', () => r(), { once: true });
          link.ch.send('x'.repeat(1024));
        });
        samples.push(performance.now() - s);
      }
      samples.sort((a, b) => a - b);
      const worker = await new Promise((resolve) => {
        const url = URL.createObjectURL(new Blob(['postMessage(typeof RTCPeerConnection)'], { type: 'text/javascript' }));
        const w = new Worker(url);
        w.onmessage = (e) => resolve(e.data);
        w.onerror = (e) => resolve(`error ${e.message}`);
      });
      return { rttMedian: samples[25], rttMax: samples[49], worker, config: link.pc.getConfiguration().iceServers?.length ?? 0 };
    }, answer);
    const linked = Date.now() - t1;
    expect(result.rttMedian).toBeLessThan(50);
    writeFileSync(
      process.env.B1471_OUT ?? '/tmp/b1471-tq7.json',
      `${JSON.stringify({ launchedMs: launched, linkedMs: linked, ...result }, null, 2)}\n`,
    );
  } finally {
    await guest.close();
    await host.close();
  }
});
