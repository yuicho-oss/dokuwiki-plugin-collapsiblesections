/* Collapsible Sections for DokuWiki. SPDX-License-Identifier: GPL-2.0-or-later */
(function () {
    'use strict';

    function init() {
        // Scope to the actual wiki page, not the sidebar, navigation, or TOC.
        var root = document.querySelector('#dokuwiki__content .page');
        if (!root || root.dataset.csInitialized) return;
        var sections = [];
        var owners = new Map();
        var editOwners = new Map();
        var serial = 0;
        var japanese = /^ja(?:-|$)/i.test(document.documentElement.lang);

        function addOwner(element, list) { owners.set(element, list.slice()); }
        function ensureId(element) {
            if (!element.id) {
                var id;
                do { id = 'cs-panel-' + (++serial); } while (document.getElementById(id));
                element.id = id;
            }
            return element.id;
        }

        // Include wraps each imported page in .plugin_include_content and may
        // interrupt a host section, reopening its levelN body after the include.
        // Scan each wrapper independently without moving nodes or letting an
        // imported heading change the host's heading stack.
        function scanIncludes(element) {
            element.querySelectorAll('.plugin_include_content').forEach(function (wrapper) {
                var outer = wrapper.parentElement.closest('.plugin_include_content');
                if (!outer || !element.contains(outer)) scan(wrapper);
            });
        }

        function scan(container) {
            var children = Array.from(container.children);
            var stack = [];
            children.forEach(function (element, index) {
                if (element.matches('.plugin_include_content')) {
                    addOwner(element, stack);
                    scan(element);
                    return;
                }
                if (!/^H[1-5]$/.test(element.tagName) || !element.id) {
                    var active = stack[stack.length - 1];
                    // A resumed body belongs to the current host section.
                    if (active && element.matches('div.level' + active.level + ':not(.inclmeta)')) {
                        addOwner(element, stack);
                    }
                    scanIncludes(element);
                    return;
                }
                var level = Number(element.tagName.slice(1));
                var body = children[index + 1];
                if (!body || !body.matches('div.level' + level + ':not(.inclmeta)')) body = null;
                while (stack.length && stack[stack.length - 1].level >= level) stack.pop();
                // The include wrapper can immediately follow an empty host body.
                if (!body && !(children[index + 1] && children[index + 1].matches('.plugin_include_content'))) {
                    addOwner(element, stack);
                    return;
                }
                var marker = body && body.firstElementChild;
                var section = {
                    heading: element, level: level,
                    parents: stack.slice(), collapsed: !!(marker && marker.classList.contains('cs-initially-collapsed')),
                    label: element.textContent.trim(), button: null
                };
                sections.push(section);
                addOwner(element, stack);
                stack.push(section);
                if (body) addOwner(body, stack);
                element.classList.forEach(function (name) {
                    var match = /^sectionedit(\d+)$/.exec(name);
                    if (match) editOwners.set(match[1], section);
                });
            });
        }
        scan(root);
        if (!sections.length) return;
        root.dataset.csInitialized = 'true';

        // Section edit forms can also occur inside included pages.
        root.querySelectorAll('.secedit.editbutton_section').forEach(function (element) {
            element.classList.forEach(function (name) {
                var match = /^editbutton_(\d+)$/.exec(name);
                var section = match && editOwners.get(match[1]);
                if (section) addOwner(element, section.parents.concat(section));
            });
        });

        function refresh() {
            owners.forEach(function (list, element) {
                element.classList.toggle('cs-section-hidden', list.some(function (section) {
                    return section.collapsed;
                }));
            });
            sections.forEach(function (section) {
                section.button.setAttribute('aria-expanded', String(!section.collapsed));
            });
        }

        sections.forEach(function (section) {
            var button = document.createElement('button');
            button.type = 'button';
            button.className = 'cs-toggle';
            button.setAttribute('aria-label', (japanese ? 'セクションの開閉: ' : 'Toggle section: ') + section.label);
            var controlled = [];
            owners.forEach(function (list, element) {
                if (list.indexOf(section) !== -1) controlled.push(ensureId(element));
            });
            button.setAttribute('aria-controls', controlled.join(' '));
            var icon = document.createElement('span');
            icon.className = 'cs-chevron';
            icon.setAttribute('aria-hidden', 'true');
            button.appendChild(icon);
            section.button = button;
            section.heading.insertBefore(button, section.heading.firstChild);
            section.heading.classList.add('cs-heading');
            function toggle() {
                section.collapsed = !section.collapsed;
                refresh();
            }
            button.addEventListener('click', function (event) {
                event.stopPropagation();
                toggle();
            });
            section.heading.addEventListener('click', function (event) {
                if (event.defaultPrevented || event.target.closest('a, button, input, select, textarea, [contenteditable]')) return;
                if (window.getSelection && !window.getSelection().isCollapsed) return;
                toggle();
            });
        });

        function reveal(hash) {
            if (!hash || hash === '#') return null;
            var id;
            try { id = decodeURIComponent(hash.slice(1)); } catch (error) { return null; }
            var target = document.getElementById(id);
            if (!target || !root.contains(target)) return null;
            var changed = false;
            sections.forEach(function (section) {
                if (!section.collapsed) return;
                var inside = section.heading.contains(target);
                owners.forEach(function (list, element) {
                    if (list.indexOf(section) !== -1 && element.contains(target)) inside = true;
                });
                if (inside) { section.collapsed = false; changed = true; }
            });
            if (changed) refresh();
            return target;
        }

        refresh();
        var target = reveal(location.hash);
        if (target) requestAnimationFrame(function () { target.scrollIntoView(); });
        window.addEventListener('hashchange', function () {
            var target = reveal(location.hash);
            if (target) requestAnimationFrame(function () { target.scrollIntoView(); });
        });
        // Expand before the browser or DokuWiki handles a same-page anchor.
        // Also works when clicking the current hash again (no hashchange).
        document.addEventListener('click', function (event) {
            if (event.button !== 0 || event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return;
            var link = event.target.closest && event.target.closest('a[href]');
            if (!link || link.hasAttribute('download') || (link.target && link.target !== '_self')) return;
            var url;
            try { url = new URL(link.href, location.href); } catch (error) { return; }
            if (url.origin === location.origin && url.pathname === location.pathname && url.search === location.search) {
                reveal(url.hash);
            }
        }, true);
    }

    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
    else init();
}());
