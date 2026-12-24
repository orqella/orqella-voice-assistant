import test from "node:test";
import assert from "node:assert/strict";
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || "playwright");

test("test clip, keyboard cancellation, pause during stop and grant withdrawal", async t => {
  const browser = await chromium.launch({executablePath:process.env.CHROMIUM_PATH});
  t.after(() => browser.close());
  const page = await browser.newPage({viewport:{width:320,height:620}});
  page.setDefaultTimeout(4000);
  const errors = [];
  page.on("pageerror", e => errors.push(e.message));
  await page.addInitScript(() => {
    const context = {node:{name:"Studio"},module:{granted_permissions:["backend","media.record"]}};
    window.posts = [];
    window.orqella = {
      ready(fn) { fn(context); },
      onContext(fn) { window.update = patch => fn({...context,...patch}); },
      async call(method, args) {
        if (method === "media.record.start") return {};
        if (method === "media.record.stop") {
          if (window.delay) await new Promise(r => { window.resume = r; });
          return {size:1000, audio:"fixture"};
        }
        if (args.method === "POST") posts.push(args.path);
        if (args.path.startsWith("/api/routes")) return {groups:[{id:"home",label:"Home",
          items:[{key:"lamp",name:"Lights",detail:"Kitchen lamp",enabled:false}]}]};
        return {ready:true, transcript:"test only",say:"Done"};
      },
    };
  });
  await page.goto(new URL("../ui/overview.html", import.meta.url).href);
  await page.click("#voiceTest");
  await page.getByText("Stop & test transcription").click();
  await page.getByText("test only").waitFor();
  await page.locator("#voiceTap").press("Enter");
  await page.keyboard.press("Escape");
  await page.getByText(/Cancelled/).waitFor();
  await page.click("#voiceTap");
  await page.evaluate(() => { window.delay = true; });
  await page.click("#voiceTap");
  await page.evaluate(() => { update({paused:true}); update({paused:false}); resume(); });
  await page.getByText(/Interrupted/).waitFor();
  await page.evaluate(() => update({module:{granted_permissions:[]}}));
  assert.ok(await page.isDisabled("#voiceButton"));
  assert.deepEqual(await page.evaluate(() => posts), ["/api/transcribe"]);
  await page.goto(new URL("../ui/settings.html", import.meta.url).href);
  await page.click("[data-route]");
  assert.match(await page.innerText("#enableReview"), /Studio.*Kitchen lamp/s);
  await page.keyboard.press("Escape");
  await page.locator("[data-route]:not(:checked)").waitFor();
  assert.deepEqual(await page.evaluate(() => posts), []);
  await page.click("[data-route]");
  await page.click("[value=enable]");
  await page.locator("[data-route]:checked").waitFor();
  assert.deepEqual(await page.evaluate(() => posts), ["/api/toggle"]);
  assert.deepEqual(errors, []);
});
