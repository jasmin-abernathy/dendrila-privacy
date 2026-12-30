'use strict';
// Real browser + unmodified WP Consent API 2.1.0 script regression test.
// Third-party requests are intercepted locally and never sent to providers.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const {chromium} = require('playwright-core');
const root = path.join(__dirname, '..');
const apiSource = process.env.WP_CONSENT_API_JS;
assert.ok(apiSource && fs.existsSync(apiSource), 'Provide the WP Consent API 2.1.0 JS source');
const fingerprint = 'a'.repeat(64);
const capture = /(?:youtube\.com|player\.vimeo\.com|google-analytics\.com|connect\.facebook\.net)$/i;
const html = [
    '<!doctype html><html><head><meta charset="utf-8"><script>',
    'window.DendrilaPrivacyConsentEarlyConfig={fingerprint:"' + fingerprint + '",wpConsentApi:true};',
    'window.DendrilaPrivacyConsent={storageKey:"pixel_trackers_manager_consent_v2",fingerprint:"' + fingerprint + '",',
    'wpConsentApi:true,retentionDays:180,style:"default",domains:{',
    'external:["youtube.com/embed","player.vimeo.com","google.com/maps/embed"],',
    'statistics:["google-analytics.com"],marketing:["connect.facebook.net"]}};',
    'window.consent_api={consent_type:"optin",waitfor_consent_hook:false,',
    'cookie_expiration:180,cookie_prefix:"wp_consent",',
    'services:[{name:"facebook-pixel",category:"marketing"},{name:"google-analytics",category:"statistics"}]};',
    '</script><script src="/assets/consent-bootstrap.js"></script>',
    '<script src="/assets/wp-consent-api.js"></script>',
    '<script>window.consentApiCalls=[];window.rawWPSetConsent=window.wp_set_consent;',
    'window.wp_set_consent=function(category,value){window.consentApiCalls.push([category,value]);',
    'return window.rawWPSetConsent(category,value);};',
    'window.wp_set_service_consent("facebook-pixel",true);</script>',
    '<script src="/assets/consent.js"></script></head><body><main id="host"></main></body></html>'
].join('\n');

const fixtureBanners = Object.fromEntries(['bar','card'].map(layout => [layout,
    require('node:child_process').execFileSync('php', [path.join(root,'tests/consent-banner-render.php'),layout], {encoding:'utf8'})]));
const server = http.createServer((req, res) => {
    let data, mime;
    if (req.url === '/') { data = html; mime = 'text/html'; }
    else if (/^\/banner\/(bar|card)$/.test(req.url)) {
        const layout = req.url.split('/')[2];
        data = html.replace('</head>', '<link rel="stylesheet" href="/assets/consent.css"></head>')
            .replace('</body>', fixtureBanners[layout] + '</body>');
        mime = 'text/html';
    } else if (req.url === '/assets/consent.css') {
        data = fs.readFileSync(path.join(root,'assets/consent.css')); mime = 'text/css';
    }
    else if (req.url === '/assets/wp-consent-api.js') {
        data = fs.readFileSync(apiSource); mime = 'application/javascript';
    } else if (req.url === '/assets/consent-bootstrap.js' || req.url === '/assets/consent.js') {
        data = fs.readFileSync(path.join(root, req.url)); mime = 'application/javascript';
    } else { res.writeHead(404); res.end(); return; }
    res.writeHead(200, {'Content-Type':mime}); res.end(data);
});
(async () => {
    let browser;
    try {
        await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
        browser = await chromium.launch({
            executablePath:process.env.CHROME_PATH || '/usr/bin/google-chrome',
            headless:true,args:['--no-sandbox','--disable-dev-shm-usage']
        });
        const page = await browser.newPage();
        const requests = [];
        const jsErrors = [];
        page.on('pageerror', e => jsErrors.push(e.message));
        page.on('request', req => {
            if (capture.test(new URL(req.url()).hostname)) { requests.push(req.url()); }
        });
        await page.route('**/*', route => {
            const url = new URL(route.request().url());
            if (url.hostname === '127.0.0.1') { return route.continue(); }
            return route.fulfill({status:200,contentType:'text/plain',body:''});
        });
        const base = 'http://127.0.0.1:' + server.address().port;
        await page.goto(base, {waitUntil:'load'});
        const initial = await page.evaluate(() => ({
            marketing:window.wp_has_consent('marketing'),
            service:window.wp_has_service_consent('facebook-pixel'),
            functional:window.wp_has_consent('functional')
        }));
        assert.equal(initial.marketing,false,'no consent before choice');
        assert.equal(initial.service,false,'previously allowed service must not bypass category');
        assert.equal(initial.functional,true,'necessary functional category should remain allowed');

        await page.evaluate(() => {
            const host = document.getElementById('host');
            const youtube = document.createElement('iframe');
            youtube.src = 'https://www.youtube.com/embed/test'; host.appendChild(youtube);
            const marketing = document.createElement('script');
            marketing.src = 'https://connect.facebook.net/en_US/fbevents.js'; host.appendChild(marketing);
            const analytics = document.createElement('img');
            analytics.src = 'https://google-analytics.com/collect'; host.appendChild(analytics);
            const preload = document.createElement('link');
            preload.rel = 'preload'; preload.as = 'script';
            preload.href = 'https://connect.facebook.net/en_US/fbevents.js';
            document.head.appendChild(preload);
            const nested = document.createElement('div');
            nested.innerHTML = '<iframe src="https://player.vimeo.com/video/123"></iframe>';
            host.appendChild(nested);
            host.insertAdjacentHTML('beforeend','<iframe src="https://www.youtube.com/embed/insert"></iframe>');
        });
        await page.waitForTimeout(350);
        assert.deepEqual(requests,[], 'no third-party request before category consent');
        const blockedCount = await page.evaluate(() => document.querySelectorAll('[data-ptm-blocked="1"]').length);
        assert.ok(blockedCount >= 6, 'injected scripts, frames and preloads neutralised');

        await page.evaluate(() => window.DendrilaPrivacyConsentAPI.saveChoice({
            statistics:true,external:false,marketing:false
        }));
        await page.waitForTimeout(350);
        assert.ok(requests.some(url=>url.includes('google-analytics.com')), 'allowed analytics request');
        assert.equal(requests.some(url=>/youtube\.com|vimeo\.com|facebook\.net/.test(url)),false);
        const narrow = await page.evaluate(() => ({
            stats:window.wp_has_consent('statistics'),
            service:window.wp_has_service_consent('facebook-pixel')
        }));
        assert.equal(narrow.stats,true,'WP Consent API reads allowed statistics');
        assert.equal(narrow.service,false,'WP Consent API 2.1 service override still denied');

        await page.evaluate(() => window.DendrilaPrivacyConsentAPI.saveChoice({
            statistics:true,external:true,marketing:true
        }));
        await page.waitForTimeout(450);
        assert.ok(requests.some(url=>url.includes('youtube.com/embed/')),'YouTube allowed after consent');
        assert.ok(requests.some(url=>url.includes('player.vimeo.com')),'Vimeo allowed after consent');
        assert.ok(requests.some(url=>url.includes('connect.facebook.net')),'marketing allowed after consent');
        const granted = await page.evaluate(() => ({
            api: Object.fromEntries(window.consentApiCalls),
            marker:document.cookie.includes('dendrila_privacy_consent_v1=1.'),
            service:window.wp_has_service_consent('facebook-pixel')
        }));
        assert.equal(granted.api.marketing,'allow');
        assert.equal(granted.api.preferences,'deny');
        assert.equal(granted.marker,true,'first-party PHP marker persisted');
        assert.equal(granted.service,true,'service allowed once category explicitly accepted');

        await page.evaluate(() => window.DendrilaPrivacyConsentAPI.saveChoice({
            statistics:false,external:false,marketing:false
        }));
        assert.equal(await page.evaluate(() => window.wp_has_service_consent('facebook-pixel')),
            false,'old explicit service grant must not survive category revocation');
        // Real browser GPC with an old stored marketing grant. Inject the standard
        // Navigator signal (Chromium may not expose it natively in the runner).
        const gpcPage = await browser.newPage();
        const gpcRequests = [];
        gpcPage.on('request', req => {
            if (capture.test(new URL(req.url()).hostname)) { gpcRequests.push(req.url()); }
        });
        gpcPage.on('pageerror', e => jsErrors.push(e.message));
        await gpcPage.route('**/*', route => {
            if (new URL(route.request().url()).hostname === '127.0.0.1') { return route.continue(); }
            return route.fulfill({status:200,contentType:'text/plain',body:''});
        });
        await gpcPage.addInitScript(fp => {
            Object.defineProperty(navigator, 'globalPrivacyControl', {configurable:true,value:true});
            try {
                localStorage.setItem('pixel_trackers_manager_consent_v2', JSON.stringify({
                    marketing:true, statistics:true, external:false, savedAt:Date.now(), fingerprint:fp
                }));
            } catch (_) {}
        }, fingerprint);
        await gpcPage.goto(base, {waitUntil:'load'});
        await gpcPage.evaluate(() => {
            const marketing = document.createElement('script');
            marketing.src = 'https://connect.facebook.net/en_US/fbevents.js';
            document.body.appendChild(marketing);
            window.DendrilaPrivacyConsentAPI.saveChoice({statistics:true,external:false,marketing:true});
        });
        await gpcPage.waitForTimeout(350);
        assert.equal(gpcRequests.some(url=>url.includes('connect.facebook.net')),false,'GPC prevents real marketing request');
        assert.equal(await gpcPage.evaluate(() => window.wp_has_service_consent('facebook-pixel')),false,'GPC denies explicit service grant');
        assert.equal(await gpcPage.evaluate(() => JSON.parse(localStorage.getItem('pixel_trackers_manager_consent_v2')).marketing),false,'GPC persists refusal');
        await gpcPage.close();
        // Render the actual PHP readiness fragment, with the plugin's real CSS.
        const rendered = require('node:child_process').execFileSync('php', [path.join(root, 'tests/privacy-readiness-render.php')], {encoding:'utf8'});
        const adminPage = await browser.newPage();
        for (const width of [320,375,430,768,1280]) {
            await adminPage.setViewportSize({width,height:900});
            await adminPage.setContent('<!doctype html><meta charset="utf-8"><style>' +
                fs.readFileSync(path.join(root,'assets/admin.css'),'utf8') +
                '</style><div class="wrap ptm-wrap"><div class="ptm-dashboard">' + rendered + '</div></div>');
            await adminPage.locator('.ptm-readiness-card summary').click();
            const geometry = await adminPage.evaluate(() => {
                const card = document.querySelector('.ptm-readiness-card');
                return {width:card.clientWidth,scroll:card.scrollWidth, viewport:document.documentElement.clientWidth,document:document.documentElement.scrollWidth};
            });
            assert.ok(geometry.scroll <= geometry.width + 1, 'readiness card overflow at '+width);
            assert.ok(geometry.document <= geometry.viewport + 1, 'page overflow at '+width);
            assert.equal(await adminPage.locator('.ptm-readiness-card details').getAttribute('open'), '', 'sources expand');
        }
        await adminPage.close();
        // Actual PHP banner markup and CSS, both layout settings, with and without GPC.
        for (const layout of ['bar','card']) {
            for (const gpc of [false,true]) {
                const bannerPage = await browser.newPage({reducedMotion:'reduce'});
                bannerPage.on('pageerror', e => jsErrors.push(e.message));
                await bannerPage.addInitScript(flag => Object.defineProperty(navigator,'globalPrivacyControl',{configurable:true,value:flag}),gpc);
                for (const width of [320,375,430,768,1280]) {
                    await bannerPage.setViewportSize({width,height:800});
                    await bannerPage.goto(base + '/banner/' + layout);
                    const rootBanner = bannerPage.locator('#pixel-trackers-manager-consent');
                    await rootBanner.waitFor({state:'visible'});
                    assert.equal(await rootBanner.locator('[data-ptm-gpc-note]').isVisible(),gpc,'GPC note only when active');
                    const reject = rootBanner.locator('[data-ptm-action="reject"]');
                    const accept = rootBanner.locator('[data-ptm-action="accept"]');
                    assert.equal(await accept.textContent(),gpc?'Accepter hors marketing':'Tout accepter');
                    await rootBanner.locator('[data-ptm-action="customize"]').click();
                    assert.equal(await rootBanner.locator('[data-ptm-category-toggle="marketing"]').isDisabled(),gpc);
                    const geo = await rootBanner.evaluate(el => {
                        const dialog=el.querySelector('.ptm-consent-dialog');
                        const a=el.querySelector('[data-ptm-action="accept"]');
                        const r=el.querySelector('[data-ptm-action="reject"]');
                        const sa=getComputedStyle(a),sr=getComputedStyle(r);
                        return {scroll:dialog.scrollWidth,width:dialog.clientWidth,left:dialog.getBoundingClientRect().left,
                            right:dialog.getBoundingClientRect().right,viewport:innerWidth,colors:sa.backgroundColor===sr.backgroundColor&&sa.color===sr.color,
                            targets:a.getBoundingClientRect().height>=44&&r.getBoundingClientRect().height>=44};
                    });
                    assert.ok(geo.scroll<=geo.width+1&&geo.left>=0&&geo.right<=geo.viewport+1,layout+' banner overflow at '+width);
                    assert.ok(geo.colors&&geo.targets,'equivalent consent controls and touch targets');
                    await accept.click();
                    assert.equal(await rootBanner.isVisible(),false,'accept closes banner');
                    assert.equal(await bannerPage.evaluate(()=>window.DendrilaPrivacyConsentAPI.getChoice().marketing),!gpc);
                    await bannerPage.evaluate(()=>{localStorage.clear();sessionStorage.clear();});
                }
                await bannerPage.close();
            }
        }
        assert.deepEqual(jsErrors, [], 'no JavaScript runtime errors');
        console.log('PASS: WP Consent API 2.1.0 + Chromium network, service overrides, marker, and revocation');
    } finally {
        if (browser) { await browser.close(); }
        await new Promise(resolve => server.close(resolve));
    }
})().catch(error=>{console.error(error);process.exitCode=1;});
