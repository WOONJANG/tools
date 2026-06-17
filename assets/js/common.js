(function () {
    var toolSearch = document.getElementById('globalToolSearch');
    var dropdown = document.getElementById('searchDropdown');
    var tools = (window.WOONIVERSE_TOOLS && window.WOONIVERSE_TOOLS.tools) ? window.WOONIVERSE_TOOLS.tools : [];
    var menuButtons = Array.prototype.slice.call(document.querySelectorAll('[data-menu-toggle]'));
    var menuItems = Array.prototype.slice.call(document.querySelectorAll('.gnb-item'));

    function escapeHtml(value) {
        return String(value)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#039;');
    }

    function resolveUrl(path) {
        var base = (window.WOONIVERSE_TOOLS && window.WOONIVERSE_TOOLS.baseUrl) ? window.WOONIVERSE_TOOLS.baseUrl : '';
        if (!base) return path;
        return base.replace(/\/$/, '') + '/' + String(path).replace(/^\//, '');
    }

    function renderSearchResults(items) {
        if (!dropdown) return;
        if (!items.length) {
            dropdown.innerHTML = '<div class="search-result-item"><strong>검색 결과 없음</strong><span>도구명을 다시 확인하세요.</span></div>';
            dropdown.classList.add('is-open');
            return;
        }

        dropdown.innerHTML = items.map(function (tool) {
            return '' +
                '<a class="search-result-item" href="' + escapeHtml(resolveUrl(tool.path)) + '">' +
                '<strong>' + escapeHtml(tool.name) + '</strong>' +
                '<span>' + escapeHtml(tool.description) + '</span>' +
                '</a>';
        }).join('');
        dropdown.classList.add('is-open');
    }

    function closeMenus() {
        menuItems.forEach(function (item) {
            item.classList.remove('is-open');
        });
        menuButtons.forEach(function (button) {
            button.setAttribute('aria-expanded', 'false');
        });
    }

    function openMenu(button) {
        var key = button.getAttribute('data-menu-toggle');
        closeMenus();
        var item = button.closest('.gnb-item');
        if (!item) return;
        item.classList.add('is-open');
        button.setAttribute('aria-expanded', 'true');
        if (key) {
            var panel = document.getElementById('menu-' + key);
            if (panel) {
                panel.scrollTop = 0;
            }
        }
    }

    menuButtons.forEach(function (button) {
        button.addEventListener('click', function (event) {
            event.stopPropagation();
            var item = button.closest('.gnb-item');
            var isOpen = item && item.classList.contains('is-open');
            if (isOpen) {
                closeMenus();
            } else {
                openMenu(button);
            }
        });
    });

    document.addEventListener('click', function (event) {
        var insideMenu = event.target.closest('.gnb-item') || event.target.closest('.search-dropdown') || event.target === toolSearch;
        if (!insideMenu) {
            closeMenus();
        }
        if (dropdown && !dropdown.contains(event.target) && event.target !== toolSearch) {
            dropdown.classList.remove('is-open');
        }
    });

    if (toolSearch && dropdown) {
        toolSearch.addEventListener('input', function () {
            var keyword = toolSearch.value.trim().toLowerCase();
            if (!keyword) {
                dropdown.classList.remove('is-open');
                dropdown.innerHTML = '';
                return;
            }

            var matched = tools.filter(function (tool) {
                var haystack = [tool.name, tool.description, tool.category_name]
                    .concat(tool.keywords || [])
                    .join(' ')
                    .toLowerCase();
                return haystack.indexOf(keyword) > -1;
            }).slice(0, 12);

            renderSearchResults(matched);
        });
    }

    function renderRecentTools(list) {
        var box = document.getElementById('recentTools');
        if (!box) return;

        if (!list || !list.length) {
            box.className = 'recent-tools empty';
            box.textContent = '최근 사용한 도구가 없습니다.';
            return;
        }

        box.className = 'recent-tools';
        box.innerHTML = list.map(function (item) {
            return '<a href="' + escapeHtml(resolveUrl(item.path)) + '">' + escapeHtml(item.name) + '</a>';
        }).join('');
    }

    function storeRecentTool() {
        var page = document.body.getAttribute('data-tool-slug');
        if (!page) return;

        var currentTool = tools.find(function (item) {
            return item.slug === page;
        });
        if (!currentTool) return;

        var key = 'wooniverse_tools_recent';
        var list = [];

        try {
            list = JSON.parse(localStorage.getItem(key) || '[]');
        } catch (e) {
            list = [];
        }

        list = list.filter(function (item) {
            return item.slug !== currentTool.slug;
        });
        list.unshift({ slug: currentTool.slug, name: currentTool.name, path: currentTool.path });
        list = list.slice(0, 8);
        localStorage.setItem(key, JSON.stringify(list));
        renderRecentTools(list);
    }

    function initRecentTools() {
        var list = [];
        try {
            list = JSON.parse(localStorage.getItem('wooniverse_tools_recent') || '[]');
        } catch (e) {
            list = [];
        }
        renderRecentTools(list);
        storeRecentTool();
    }

    window.WoolToolCommon = {
        copyText: function (value) {
            if (navigator.clipboard && navigator.clipboard.writeText) {
                return navigator.clipboard.writeText(String(value));
            }
            var ta = document.createElement('textarea');
            ta.value = String(value);
            ta.style.position = 'fixed';
            ta.style.opacity = '0';
            document.body.appendChild(ta);
            ta.select();
            document.execCommand('copy');
            ta.remove();
            return Promise.resolve();
        },
        downloadDataUrl: function (filename, dataUrl) {
            var a = document.createElement('a');
            a.href = dataUrl;
            a.download = filename;
            a.click();
        },
        downloadBlob: function (filename, blob) {
            var url = URL.createObjectURL(blob);
            var a = document.createElement('a');
            a.href = url;
            a.download = filename;
            a.click();
            setTimeout(function () {
                URL.revokeObjectURL(url);
            }, 1000);
        },
        setMessage: function (element, type, text) {
            if (!element) return;
            element.className = 'notice ' + (type || '');
            element.textContent = text;
            element.classList.remove('hidden');
        },
        clearMessage: function (element) {
            if (!element) return;
            element.className = 'notice hidden';
            element.textContent = '';
        },
        sanitizeFilename: function (name) {
            return String(name || 'item')
                .replace(/[\/:*?"<>|]+/g, '-')
                .replace(/\s+/g, '_')
                .replace(/_+/g, '_')
                .replace(/^[_\-.]+|[_\-.]+$/g, '') || 'item';
        }
    };

    initRecentTools();
})();
