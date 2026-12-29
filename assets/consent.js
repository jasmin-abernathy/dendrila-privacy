(function () {
    'use strict';

    var cfg = window.DendrilaPrivacyConsent || window.PixelTrackersManagerConsent || {};
    var storageKey = cfg.storageKey || 'pixel_trackers_manager_consent_v1';
    var current = null;
    var lastFocusedElement = null;
    var mountedRoot = null;

    function readChoice() {
        try {
            var saved = JSON.parse(localStorage.getItem(storageKey) || 'null');
            if (!saved || !saved.savedAt) {
                return null;
            }
            if (cfg.fingerprint && saved.fingerprint !== cfg.fingerprint) {
                return null;
            }
            var age = Date.now() - Number(saved.savedAt);
            if (age > Number(cfg.retentionDays || 180) * 86400000) {
                return null;
            }
            // A GPC opt-out must not silently restore an older marketing grant
            // when the signal is no longer sent. Keep the original age/fingerprint.
            if (gpcActive() && saved.marketing === true) {
                saved.marketing = false;
                try { localStorage.setItem(storageKey, JSON.stringify(saved)); } catch (e) {}
            }
            return saved;
        } catch (e) {
            return null;
        }
    }

    function gpcActive() {
        return !cfg.preview && !cfg.testMode && !!(window.navigator && window.navigator.globalPrivacyControl === true);
    }

    function allowed(category) {
        return !(category === 'marketing' && gpcActive()) && !!(current && current[category] === true);
    }

    function classify(url) {
        var value = String(url || '').toLowerCase();
        var domains = cfg.domains || {};
        var category;
        var i;

        for (category in domains) {
            if (!Object.prototype.hasOwnProperty.call(domains, category)) {
                continue;
            }
            for (i = 0; i < domains[category].length; i += 1) {
                if (value.indexOf(String(domains[category][i]).toLowerCase()) !== -1) {
                    return category;
                }
            }
        }
        return '';
    }

    function blockNode(node) {
        if (!node || node.nodeType !== 1) {
            return node;
        }

        var tag = (node.tagName || '').toLowerCase();
        var src = '';
        try {
            src = node.src || node.getAttribute('src') || '';
        } catch (e) {
            src = '';
        }

        var category = classify(src);
        if (!category || allowed(category)) {
            return node;
        }

        if (tag === 'script') {
            if (src) {
                node.setAttribute('data-ptm-src', src);
                node.removeAttribute('src');
            }
            var type = node.getAttribute('type');
            if (type && type !== 'text/plain') {
                node.setAttribute('data-ptm-type', type);
            }
            node.setAttribute('type', 'text/plain');
        } else if (tag === 'iframe') {
            if (src) {
                node.setAttribute('data-ptm-src', src);
                node.setAttribute('src', 'about:blank');
            }
        } else if (tag === 'img') {
            if (src) {
                node.setAttribute('data-ptm-src', src);
                node.removeAttribute('src');
            }
        }

        node.setAttribute('data-ptm-category', category);
        node.setAttribute('data-ptm-blocked', '1');
        return node;
    }

    var nativeAppendChild = Element.prototype.appendChild;
    var nativeInsertBefore = Element.prototype.insertBefore;
    var previousSetAttribute = Element.prototype.setAttribute;

    Element.prototype.setAttribute = function (name, value) {
        var tag = (this.tagName || '').toLowerCase();
        if (String(name).toLowerCase() === 'src' && (tag === 'script' || tag === 'iframe' || tag === 'img')) {
            var category = classify(value);
            if (category && !allowed(category)) {
                previousSetAttribute.call(this, 'data-ptm-src', value);
                previousSetAttribute.call(this, 'data-ptm-category', category);
                previousSetAttribute.call(this, 'data-ptm-blocked', '1');
                if (tag === 'script') {
                    previousSetAttribute.call(this, 'type', 'text/plain');
                    return;
                }
                if (tag === 'iframe') {
                    return previousSetAttribute.call(this, 'src', 'about:blank');
                }
                if (tag === 'img') {
                    return;
                }
            }
        }
        return previousSetAttribute.call(this, name, value);
    };

    Element.prototype.appendChild = function (node) {
        return nativeAppendChild.call(this, blockNode(node));
    };

    Element.prototype.insertBefore = function (node, referenceNode) {
        return nativeInsertBefore.call(this, blockNode(node), referenceNode);
    };

    function guardSrc(prototype) {
        try {
            var descriptor = Object.getOwnPropertyDescriptor(prototype, 'src');
            if (!descriptor || !descriptor.get || !descriptor.set || descriptor.configurable === false) {
                return;
            }

            Object.defineProperty(prototype, 'src', {
                configurable: true,
                enumerable: descriptor.enumerable,
                get: descriptor.get,
                set: function (value) {
                    var category = classify(value);
                    var tag = (this.tagName || '').toLowerCase();
                    if (category && !allowed(category)) {
                        previousSetAttribute.call(this, 'data-ptm-src', value);
                        previousSetAttribute.call(this, 'data-ptm-category', category);
                        previousSetAttribute.call(this, 'data-ptm-blocked', '1');
                        if (tag === 'script') {
                            previousSetAttribute.call(this, 'type', 'text/plain');
                        } else if (tag === 'iframe') {
                            descriptor.set.call(this, 'about:blank');
                        }
                        return;
                    }
                    return descriptor.set.call(this, value);
                }
            });
        } catch (e) {
            // Server-side neutralisation remains available if a browser refuses this guard.
        }
    }

    if (window.HTMLScriptElement) {
        guardSrc(window.HTMLScriptElement.prototype);
    }
    if (window.HTMLIFrameElement) {
        guardSrc(window.HTMLIFrameElement.prototype);
    }
    if (window.HTMLImageElement) {
        guardSrc(window.HTMLImageElement.prototype);
    }

    function testChoice() {
        if (!cfg.testMode) { return null; }
        if (cfg.testMode === 'accept') { return {statistics:true, external:true, marketing:true, savedAt:Date.now(), fingerprint:cfg.fingerprint || ''}; }
        if (cfg.testMode === 'statistics') { return {statistics:true, external:false, marketing:false, savedAt:Date.now(), fingerprint:cfg.fingerprint || ''}; }
        return {statistics:false, external:false, marketing:false, savedAt:Date.now(), fingerprint:cfg.fingerprint || ''};
    }

    current = cfg.preview ? null : (testChoice() || readChoice());

    function activateAllowedResources() {
        document.querySelectorAll('[data-ptm-blocked="1"][data-ptm-category]').forEach(function (element) {
            var category = element.getAttribute('data-ptm-category');
            if (!allowed(category)) {
                return;
            }

            var tag = element.tagName.toLowerCase();
            var src = element.getAttribute('data-ptm-src');
            var href = element.getAttribute('data-ptm-href');

            if (tag === 'script') {
                var replacement = document.createElement('script');
                Array.prototype.slice.call(element.attributes).forEach(function (attribute) {
                    if (['type', 'data-ptm-src', 'data-ptm-category', 'data-ptm-blocked', 'data-ptm-type'].indexOf(attribute.name) === -1) {
                        replacement.setAttribute(attribute.name, attribute.value);
                    }
                });
                var originalType = element.getAttribute('data-ptm-type');
                if (originalType) {
                    replacement.type = originalType;
                }
                if (src) {
                    replacement.src = src;
                }
                if (element.textContent) {
                    replacement.textContent = element.textContent;
                }
                if (element.parentNode) {
                    element.parentNode.replaceChild(replacement, element);
                }
                return;
            }

            if (src && tag !== 'link') {
                element.setAttribute('src', src);
            }
            if (href && tag === 'link') {
                element.setAttribute('href', href);
            }
            element.removeAttribute('data-ptm-blocked');
        });
    }

    var diviMapsInitialised = false;
    var diviRecaptchaInitialised = false;

    function reinitialiseDiviIntegrations() {
        // Divi modules may have attempted to initialise while an optional third-party
        // resource was still blocked. Once the visitor allows it, give Divi a chance
        // to initialise the affected module again. This adapter is deliberately small
        // and only calls public/global runtime hooks when Divi itself exposes them.
        if (allowed('external') && document.querySelector('.et_pb_map_container') && !diviMapsInitialised) {
            var mapAttempts = 0;
            var initMaps = function () {
                mapAttempts += 1;
                if (window.jQuery && typeof window.et_pb_map_init === 'function') {
                    window.jQuery('.et_pb_map_container').each(function () {
                        try { window.et_pb_map_init(window.jQuery(this)); } catch (e) {}
                    });
                    diviMapsInitialised = true;
                    return;
                }
                if (mapAttempts < 8) { window.setTimeout(initMaps, 500); }
            };
            window.setTimeout(initMaps, 180);
        }

        // reCAPTCHA is not force-classified by PTM because its legal treatment depends
        // on context. If another rule has delayed it and Divi exposes its own runtime
        // reinitializer after consent, use that hook without making reCAPTCHA a tracker
        // category by default.
        if (!diviRecaptchaInitialised && document.querySelector('.et_pb_contact_form_container')) {
            var recaptchaAttempts = 0;
            var initRecaptcha = function () {
                recaptchaAttempts += 1;
                var api = window.etCore && window.etCore.api && window.etCore.api.spam && window.etCore.api.spam.recaptcha;
                if (api && typeof api.init === 'function' && (window.grecaptcha || document.querySelector('script[src*="recaptcha"]'))) {
                    try { api.init(); diviRecaptchaInitialised = true; } catch (e) {}
                    return;
                }
                if (recaptchaAttempts < 6) { window.setTimeout(initRecaptcha, 500); }
            };
            window.setTimeout(initRecaptcha, 220);
        }
    }

    function announceConsentUpdate() {
        try {
            document.dispatchEvent(new CustomEvent('pixel-trackers-manager:consent-updated', {
                detail: {
                    statistics: allowed('statistics'),
                    external: allowed('external'),
                    marketing: allowed('marketing')
                }
            }));
        } catch (e) {}
    }

    function announceDialogEvent(name) {
        try {
            document.dispatchEvent(new CustomEvent('pixel-trackers-manager:consent-' + name));
        } catch (e) {}
    }

    function syncEarlyGuard(choice) {
        var earlyGuard = window.DendrilaPrivacyConsentEarly || window.PixelTrackersManagerConsentEarly;
        if (earlyGuard && typeof earlyGuard.setCurrent === 'function') {
            earlyGuard.setCurrent(choice);
        }
    }

    function normaliseChoice(choice) {
        choice = choice || {};
        return {
            statistics: choice.statistics === true,
            external: choice.external === true,
            marketing: !gpcActive() && choice.marketing === true
        };
    }

    // WP Consent API 2.1.0 supports per-service overrides. Its native
    // wp_has_service_consent() can return true for an old explicit grant even
    // when the user has rejected the matching category in Dendrila.
    function wpCategoryAllowed(category) {
        if (category === 'functional') { return true; }
        if (category === 'statistics' || category === 'statistics-anonymous') {
            return allowed('statistics');
        }
        if (category === 'marketing') { return allowed('marketing'); }
        // Dendrila does not conflate external videos with general preferences.
        return false;
    }

    function guardWPConsentReaders() {
        if (typeof window.wp_has_consent === 'function' && !window.wp_has_consent.dendrilaGuarded) {
            var previousCategoryCheck = window.wp_has_consent;
            var categoryGuard = function (category) {
                if (!wpCategoryAllowed(category)) { return false; }
                if (category === 'functional') { return true; }
                return previousCategoryCheck.apply(this, arguments);
            };
            categoryGuard.dendrilaGuarded = true;
            window.wp_has_consent = categoryGuard;
        }
        if (typeof window.wp_has_service_consent === 'function' && !window.wp_has_service_consent.dendrilaGuarded) {
            var previousServiceCheck = window.wp_has_service_consent;
            var serviceGuard = function (service) {
                var category = typeof window.wp_get_service_category === 'function'
                    ? window.wp_get_service_category(service) : 'marketing';
                return wpCategoryAllowed(category) && previousServiceCheck.apply(this, arguments);
            };
            serviceGuard.dendrilaGuarded = true;
            window.wp_has_service_consent = serviceGuard;
        }
    }

    // WP Consent API reads its own cookies on PHP requests; Dendrila's canonical
    // choice lives in localStorage. A first-party, non-identifying marker lets
    // PHP reject stale WP API cookies and explicit service grants. The marker
    // expires at exactly the same time as the localStorage choice.
    function syncChoiceMarkerCookie() {
        if (!cfg.wpConsentApi || cfg.preview || cfg.testMode) { return; }
        var name = 'dendrila_privacy_consent_v1';
        var ageLimit = Math.max(1, Number(cfg.retentionDays || 180)) * 86400000;
        var valid = current && current.savedAt && cfg.fingerprint &&
            /^[a-f0-9]{64}$/.test(String(cfg.fingerprint)) &&
            current.fingerprint === cfg.fingerprint;
        var expiresIn = valid ? Math.floor((Number(current.savedAt) + ageLimit - Date.now()) / 1000) : 0;
        var value = valid && expiresIn > 0 ? (
            '1.' + Number(current.savedAt) + '.' +
            (allowed('statistics') ? '1' : '0') +
            (allowed('external') ? '1' : '0') +
            (allowed('marketing') ? '1' : '0') +
            '.' + cfg.fingerprint
        ) : '';
        try {
            document.cookie = name + '=' + value + '; Path=/; Max-Age=' +
                Math.max(0, expiresIn) + '; SameSite=Lax' +
                (window.location && window.location.protocol === 'https:' ? '; Secure' : '');
        } catch (e) {
            // If cookies are disabled, PHP-side optional consent stays denied.
        }
    }

    // The Dendrila UI depends on the wp-consent-api script when installed; its
    // early tracker blocker remains standalone in the head.
    function syncWPConsentAPI() {
        if (!cfg.wpConsentApi) { return; }
        window.wp_consent_type = 'optin';
        guardWPConsentReaders();
        try { document.dispatchEvent(new CustomEvent('wp_consent_type_defined')); } catch (e) {}
        if (cfg.preview || cfg.testMode || typeof window.wp_set_consent !== 'function') { return; }
        var values = {
            functional: 'allow',
            preferences: 'deny',
            'statistics-anonymous': allowed('statistics') ? 'allow' : 'deny',
            statistics: allowed('statistics') ? 'allow' : 'deny',
            marketing: allowed('marketing') ? 'allow' : 'deny'
        };
        Object.keys(values).forEach(function (category) {
            window.wp_set_consent(category, values[category]);
        });
    }

    function saveChoice(choice) {
        choice = normaliseChoice(choice);
        choice.savedAt = Date.now();
        choice.fingerprint = cfg.fingerprint || '';
        if (!cfg.preview && !cfg.testMode) {
            try {
                localStorage.setItem(storageKey, JSON.stringify(choice));
            } catch (e) {
                // Consent still works for the current page if storage is unavailable.
            }
        }
        current = choice;
        syncEarlyGuard(choice);
        syncChoiceMarkerCookie();
        syncWPConsentAPI();
        activateAllowedResources();
        reinitialiseDiviIntegrations();
        announceConsentUpdate();
        hideBanner(true);
    }

    function saveAll(value) {
        saveChoice({
            statistics: value,
            external: value,
            marketing: value
        });
    }

    function bannerRoot() {
        if (mountedRoot) {
            return mountedRoot;
        }
        mountedRoot = document.getElementById('pixel-trackers-manager-consent');
        return mountedRoot;
    }

    function mountConsentRoot() {
        var root = bannerRoot();
        if (!root || !document.body) {
            return root;
        }
        if (root.parentNode !== document.body) {
            nativeAppendChild.call(document.body, root);
        }
        root.setAttribute('data-ptm-mounted', 'body');
        return root;
    }

    function syncPreferenceToggles(root) {
        if (!root) {
            return;
        }
        root.querySelectorAll('[data-ptm-category-toggle]').forEach(function (toggle) {
            var category = toggle.getAttribute('data-ptm-category-toggle');
            toggle.checked = allowed(category);
            if (category === 'marketing' && gpcActive()) { toggle.disabled = true; }
        });
    }

    function setPreferencesVisible(root, visible) {
        if (!root) {
            return;
        }
        var preferences = root.querySelector('.ptm-consent-preferences');
        var customize = root.querySelector('[data-ptm-action="customize"]');
        if (!preferences) {
            return;
        }
        if (visible) {
            syncPreferenceToggles(root);
        }
        preferences.hidden = !visible;
        if (customize) {
            customize.setAttribute('aria-expanded', visible ? 'true' : 'false');
        }
    }

    function hideBanner(restoreFocus) {
        var root = bannerRoot();
        if (root) {
            root.hidden = true;
            root.setAttribute('aria-hidden', 'true');
        }
        announceDialogEvent('closed');
        if (restoreFocus && lastFocusedElement && typeof lastFocusedElement.focus === 'function') {
            try {
                lastFocusedElement.focus();
            } catch (e) {
                // No action needed if the previous element disappeared.
            }
        }
    }

    function showBanner(force, openPreferences) {
        var root = mountConsentRoot();
        if (!root) {
            return;
        }
        if (!force && current && !cfg.preview) {
            root.hidden = true;
            root.setAttribute('aria-hidden', 'true');
            return;
        }
        if (gpcActive()) {
            var gpcNote = root.querySelector('[data-ptm-gpc-note]');
            if (gpcNote) { gpcNote.hidden = false; }
            var accept = root.querySelector('[data-ptm-action="accept"]');
            if (accept) { accept.textContent = 'Accepter hors marketing'; }
        }
        lastFocusedElement = document.activeElement;
        setPreferencesVisible(root, !!openPreferences);
        root.hidden = false;
        root.setAttribute('aria-hidden', 'false');
        announceDialogEvent('opened');
        var dialog = root.querySelector('.ptm-consent-dialog');
        if (dialog) {
            window.setTimeout(function () {
                dialog.focus();
            }, 0);
        }
    }

    function openPreferences() {
        showBanner(true, true);
    }

    function closeWithoutChoice() {
        try {
            sessionStorage.setItem('pixel_trackers_manager_consent_closed', '1');
        } catch (e) {
            // Session storage is only a convenience to avoid reopening after a close.
        }
        hideBanner(true);
    }

    function trapKeyboard(event, root) {
        if (event.key === 'Escape') {
            event.preventDefault();
            closeWithoutChoice();
            return;
        }
        if (event.key !== 'Tab') {
            return;
        }

        var focusable = Array.prototype.slice.call(root.querySelectorAll(
            'button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])'
        )).filter(function (element) {
            return !element.hidden && element.offsetParent !== null;
        });

        if (!focusable.length) {
            return;
        }

        var first = focusable[0];
        var last = focusable[focusable.length - 1];
        if (event.shiftKey && document.activeElement === first) {
            event.preventDefault();
            last.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
            event.preventDefault();
            first.focus();
        }
    }

    function inheritSiteStyle() {
        if (cfg.style !== 'inherit') {
            return;
        }

        var root = bannerRoot();
        if (!root || !document.body) {
            return;
        }

        var bodyStyle = window.getComputedStyle(document.body);
        var representativeButton = document.querySelector(
            '.elementor-button, .et_pb_button, .bricks-button, .fl-button, .vc_btn3, .wp-element-button, button[type="submit"], input[type="submit"]'
        );
        var buttonStyle = representativeButton ? window.getComputedStyle(representativeButton) : null;

        root.style.setProperty('--pixel-trackers-manager-font', bodyStyle.fontFamily || 'inherit');
        if (buttonStyle && buttonStyle.borderRadius) {
            root.style.setProperty('--pixel-trackers-manager-radius', buttonStyle.borderRadius);
        }

        // Brand colours are deliberately not copied. Accept and reject must remain equivalent.
    }

    function eventClosest(event, selector) {
        var target = event.target;
        if (!target) {
            return null;
        }
        if (target.nodeType === 3) {
            target = target.parentElement;
        }
        return target && typeof target.closest === 'function' ? target.closest(selector) : null;
    }

    function handleDocumentClick(event) {
        var openControl = eventClosest(event, '[data-ptm-consent-open], .ptm-consent-open');
        if (openControl) {
            event.preventDefault();
            openPreferences();
            return;
        }

        var actionControl = eventClosest(event, '#pixel-trackers-manager-consent [data-ptm-action], #pixel-trackers-manager-consent .ptm-consent-close');
        if (!actionControl) {
            return;
        }

        var root = bannerRoot();
        if (!root || !root.contains(actionControl)) {
            return;
        }

        event.preventDefault();
        var action = actionControl.getAttribute('data-ptm-action');
        if (!action && actionControl.classList.contains('ptm-consent-close')) {
            action = 'close';
        }

        if (action === 'reject') {
            saveAll(false);
        } else if (action === 'accept') {
            saveAll(true);
        } else if (action === 'customize') {
            var preferences = root.querySelector('.ptm-consent-preferences');
            setPreferencesVisible(root, !!(preferences && preferences.hidden));
        } else if (action === 'save') {
            var choice = { statistics: false, external: false, marketing: false };
            root.querySelectorAll('[data-ptm-category-toggle]').forEach(function (toggle) {
                choice[toggle.getAttribute('data-ptm-category-toggle')] = !!toggle.checked;
            });
            saveChoice(choice);
        } else if (action === 'close') {
            closeWithoutChoice();
        }
    }

    function exposePublicApi() {
        var api = {
            open: function (mode) {
                showBanner(true, mode === true || mode === 'preferences' || !!(mode && mode.preferences));
            },
            openPreferences: openPreferences,
            close: function () {
                hideBanner(true);
            },
            getChoice: function () {
                if (!current) {
                    return null;
                }
                return {
                    statistics: current.statistics === true,
                    external: current.external === true,
                    marketing: allowed('marketing'),
                    savedAt: current.savedAt || null,
                    fingerprint: current.fingerprint || ''
                };
            },
            saveChoice: function (choice) {
                saveChoice(choice);
            }
        };

        window.DendrilaPrivacyConsentAPI = api;
        // Pre-publication API alias retained so test sites and integrations do not break.
        window.PixelTrackersManagerConsentAPI = api;
        cfg.open = api.open;
        cfg.openPreferences = api.openPreferences;
        cfg.close = api.close;
        cfg.getChoice = api.getChoice;
        cfg.saveChoice = api.saveChoice;
        window.DendrilaPrivacyConsent = cfg;
        window.PixelTrackersManagerConsent = cfg;
    }

    function initialise() {
        current = cfg.preview ? null : (testChoice() || readChoice());
        syncEarlyGuard(current);
        syncChoiceMarkerCookie();
        syncWPConsentAPI();
        mountConsentRoot();
        activateAllowedResources();
        reinitialiseDiviIntegrations();
        inheritSiteStyle();

        var root = bannerRoot();
        if (root) {
            root.addEventListener('keydown', function (event) {
                trapKeyboard(event, root);
            });
        }

        var closedThisSession = false;
        try {
            closedThisSession = sessionStorage.getItem('pixel_trackers_manager_consent_closed') === '1';
        } catch (e) {
            closedThisSession = false;
        }

        if (!current && !closedThisSession) {
            showBanner(false, false);
        }
    }

    // Catch uncommon script optimisers which defer the separate WP API until load.
    if (cfg.wpConsentApi && typeof window.addEventListener === 'function') {
        window.addEventListener('load', syncWPConsentAPI);
    }

    // Register this as soon as the head script executes. Builders can attach their own
    // bubbling handlers later; PTM sees consent controls first in the capture phase.
    document.addEventListener('click', handleDocumentClick, true);
    exposePublicApi();

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', initialise);
    } else {
        initialise();
    }
}());
