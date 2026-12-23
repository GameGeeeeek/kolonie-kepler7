'use strict';
const assert = require('node:assert/strict');
const fixture = require('./lib/ideas-fixture');

(async () => {
  for (const language of ['de', 'en']) {
    const calls = [];
    const f = await fixture('render,stopped:()=>saveConflictDetected && !sitzungAktiv && !authToken', language, {
      api: async ({path,request,json}) => {
        if (path !== 'konto/selbst-loeschen') return false;
        assert.equal(request.method(), 'POST');
        calls.push(request.postDataJSON());
        await (calls.length === 1 ? json({error:'Passwort stimmt nicht.'}, 403) : json({ok:true, ab:Date.now()+604800000}));
        return true;
      }
    });
    try {
      const p = f.page;
      // Das Willkommen-Fenster kann auch nach dem Laden des Testspielstands erscheinen.
      await p.addStyleTag({content:'#welcomeBackOverlay, #welcomeNewOverlay, #kofiEmailPromptOverlay { display:none !important }'});
      await p.evaluate(()=>__ideas.show('einstellungen'));
      const open = async () => {
        await p.locator('#deleteOwnAccount summary').click();
        await p.waitForFunction(()=>document.querySelector('#deleteOwnName').textContent==='ideenprobe');
      };
      await open();
      if (process.env.K7_KONTO_BILD) {
        await p.locator('#deleteOwnAccount').evaluate(el=>el.scrollIntoView({block:'center'}));
        await p.screenshot({path:process.env.K7_KONTO_BILD+'-'+language+'.png'});
      }
      assert.match(await p.locator('#deleteOwnForm').textContent(),language==='de'?/sieben Tagen/:/seven days/);
      await p.fill('#deleteOwnPassword','abbruch');
      assert.ok(await p.isDisabled('#deleteOwnSubmit'));
      await p.check('#deleteOwnConfirm');
      await p.click('#deleteOwnCancel');
      await open();
      assert.equal(await p.inputValue('#deleteOwnPassword'),'');
      assert.ok(!await p.isChecked('#deleteOwnConfirm'));
      assert.equal(calls.length,0);
      for (const password of ['falsch','probe']) {
        await p.fill('#deleteOwnPassword',password);
        await p.evaluate(()=>__ideas.render());
        await p.check('#deleteOwnConfirm');
        assert.ok(await p.isEnabled('#deleteOwnSubmit'));
        await p.click('#deleteOwnSubmit');
        if (password==='falsch'){
          await p.waitForSelector('#deleteOwnError:not(:empty)');
          assert.ok(!await p.evaluate(()=>__ideas.stopped()));
          assert.ok(await p.isDisabled('#deleteOwnSubmit'));
        }
      }
      await p.waitForSelector('#conflictOverlay');
      assert.deepEqual(calls.map(x=>x.username),['ideenprobe','ideenprobe']);
      assert.deepEqual(calls[1], {username:'ideenprobe',password:'probe',bestaetigt:true});
      assert.ok(await p.evaluate(()=>__ideas.stopped() && !localStorage.getItem('kepler7_token')));
      assert.equal(f.errors.length,0,f.errors.join('\n'));
      console.log('OK Konto selbst löschen',language);
    } finally { await f.close(); }
  }
})().catch(e=>{console.error(e);process.exitCode=1;});
