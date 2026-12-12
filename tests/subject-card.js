'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.resolve(__dirname, '..');
const source = fs.readFileSync(path.join(root, 'assets', 'js', 'PandaBangumi.js'), 'utf8');
const fixtures = JSON.parse(
    fs.readFileSync(path.join(__dirname, 'fixtures', 'subject-card-types.json'), 'utf8')
);

class FakeElement {
    constructor(tagName = 'div') {
        this.tagName = tagName.toUpperCase();
        this.children = [];
        this.dataset = {};
        this.attributes = {};
        this.className = '';
        this.style = {};
        this.textContent = '';
        this.isConnected = true;
        this.classList = {
            add: (...names) => {
                const classNames = new Set(this.className.split(/\s+/).filter(Boolean));
                names.forEach(name => classNames.add(name));
                this.className = [...classNames].join(' ');
            },
            remove: (...names) => {
                const removed = new Set(names);
                this.className = this.className.split(/\s+/).filter(name => name && !removed.has(name)).join(' ');
            },
            contains: name => this.className.split(/\s+/).includes(name),
            toggle: (name, force) => {
                const enabled = force === undefined ? !this.classList.contains(name) : Boolean(force);
                if (enabled) this.classList.add(name);
                else this.classList.remove(name);
                return enabled;
            }
        };
    }

    appendChild(child) {
        this.children.push(child);
        return child;
    }

    setAttribute(name, value) {
        this.attributes[name] = String(value);
    }

    getAttribute(name) {
        return Object.prototype.hasOwnProperty.call(this.attributes, name) ? this.attributes[name] : null;
    }

    insertBefore(child) {
        this.children.push(child);
        return child;
    }

    remove() {}

    replaceWith() {}

    querySelector(selector) {
        const className = selector.startsWith('.') ? selector.slice(1) : '';
        if (!className) return null;
        for (const child of this.children) {
            if (child.classList && child.classList.contains(className)) return child;
            const nested = child.querySelector ? child.querySelector(selector) : null;
            if (nested) return nested;
        }
        return null;
    }

    querySelectorAll(selector) {
        const results = [];
        const match = element => {
            if (selector === '.cal-panel') return element.classList && element.classList.contains('cal-panel');
            if (selector === '.bgm-poster-card') return element.classList && element.classList.contains('bgm-poster-card');
            if (selector === '.bgm-poster-card[data-cover-url]') {
                return element.classList && element.classList.contains('bgm-poster-card') && Boolean(element.dataset.coverUrl);
            }
            return false;
        };
        const visit = element => {
            for (const child of element.children) {
                if (match(child)) results.push(child);
                if (child.children && child.children.length > 0) visit(child);
            }
        };
        visit(this);
        return results;
    }

    addEventListener(name, callback) {
        this.listeners = { ...(this.listeners || {}), [name]: callback };
    }
}

class FakeButtonElement extends FakeElement {
    constructor() {
        super('button');
    }
}

const sandbox = {
    AbortController,
    HTMLButtonElement: FakeButtonElement,
    URL,
    clearTimeout,
    console: { error() {}, log() {} },
    document: {
        addEventListener() {},
        createElement(tagName) {
            return tagName === 'button' ? new FakeButtonElement() : new FakeElement(tagName);
        },
        readyState: 'loading'
    },
    module: { exports: {} },
    setTimeout,
    window: {
        PandaBangumi: {},
        bgmBase: 'https://blog.example/PandaBangumi',
        location: {
            href: 'https://blog.example/post',
            origin: 'https://blog.example'
        }
    }
};

vm.createContext(sandbox);
vm.runInContext(source, sandbox, { filename: 'PandaBangumi.js' });
assert.equal(typeof sandbox.window.PandaBangumi.init, 'function');
assert.equal(typeof sandbox.window.PandaBangumi.requestQueue.enqueue, 'function');
[
    'fetchJson',
    'normalizeSubjectCardData',
    'rgbToHsl',
    'findInfo',
    'safeImageUrl',
    'buildBgmUrl',
    'PandaBangumiRuntime',
    'PandaBangumiCollectionTypes'
].forEach(name => {
    assert.equal(sandbox[name], undefined);
    assert.equal(Object.prototype.hasOwnProperty.call(sandbox, name), false);
});
const {
    abortPendingRequests,
    buildBgmUrl,
    buildCalendarCoverUrl,
    buildCollectionCoverUrl,
    buildSubjectCoverUrl,
    centerCalendarTab,
    createCalendarControls,
    createCalendarLoadingState,
    createCardLoadingState,
    createPosterCard,
    createRequestController,
    createRequestQueue,
    fetchJson,
    formatWatcherText,
    getAirDateBadge,
    getRememberedSubjectType,
    hslToRgb,
    isCompletedCollectionType: isCompletedCollection,
    loadCalendar,
    loadImageResource,
    loadImageWithFallback,
    loadMoreBgm,
    normalizeCollectionType: normalizeCollection,
    normalizeSubjectCardData: normalize,
    pickMusicObiColor,
    relativeLuminance,
    rememberSubjectType,
    renderCard,
    renderCardError,
    safeImageUrl,
    shouldShowPosterProgress: shouldShowProgress
} = sandbox.module.exports;

const calendarLoadingState = createCalendarLoadingState();
assert.equal(calendarLoadingState.className, 'bgm-calendar-skeleton');
assert.equal(calendarLoadingState.attributes.role, 'status');
assert.equal(calendarLoadingState.children.length, 2);
assert.equal(calendarLoadingState.children[0].className, 'bgm-calendar-skeleton__sr-only');
assert.equal(calendarLoadingState.children[1].className, 'bgm-calendar-skeleton__grid');
assert.equal(calendarLoadingState.children[1].children.length, 4);
assert.equal(calendarLoadingState.children[1].children.every(child => (
    child.className === 'bgm-poster-card bgm-poster-card--skeleton is-cover-loading'
)), true);
assert.deepEqual(calendarLoadingState.children[1].children[0].children[0].children.map(child => child.className), [
    'bgm-poster-card__placeholder bgm-poster-card__placeholder--title',
    'bgm-poster-card__placeholder bgm-poster-card__placeholder--meta'
]);

const calendarControls = createCalendarControls(2);
assert.equal(calendarControls.header.className, 'bgm-calendar-header');
assert.deepEqual(calendarControls.header.children.map(child => child.className), ['cal-week-picker']);
const calendarTrigger = calendarControls.header.children[0].children[0];
assert.deepEqual(calendarTrigger.children.map(child => child.className), [
    'cal-week-trigger__label',
    'cal-week-trigger__count',
    'cal-week-trigger__chevron'
]);
assert.equal(calendarTrigger.children[0].textContent, '周二');
assert.equal(calendarTrigger.children[1].textContent, '');
assert.equal(calendarControls.tabs.className, 'cal-tabs');
assert.equal(calendarControls.tabs.children.length, 7);
assert.equal(calendarControls.tabs.children[0].textContent, '周一');
assert.equal(calendarControls.tabs.children[1].textContent, '周二');
assert.equal(calendarControls.tabs.children[1].classList.contains('active'), true);
assert.equal(calendarControls.tabs.children[1].attributes['aria-current'], 'date');

const fakeCalendarPanels = counts => ({
    querySelectorAll: () => counts.map((count, index) => ({
        dataset: { dayId: String(index + 1) },
        classList: { toggle() {} },
        querySelectorAll: () => ({ length: count })
    }))
});
calendarControls.setPanels(fakeCalendarPanels([3, 1, 0, 0, 12, 0, 2]));
assert.equal(calendarControls.tabs.children[0].textContent, '周一');
assert.equal(calendarControls.tabs.children[2].classList.contains('is-empty'), true);
assert.equal(calendarControls.tabs.children[4].classList.contains('is-empty'), false);
assert.equal(calendarControls.tabs.children[4].attributes['aria-label'], '星期五，12 部');
assert.equal(calendarControls.tabs.children[5].attributes['aria-label'], '星期六，暂无');
assert.equal(calendarTrigger.children[1].textContent, '1 部');
assert.equal(calendarTrigger.attributes['aria-label'], '选择星期，当前星期二，1 部');

const loadingState = createCardLoadingState();
assert.equal(loadingState.className, 'bgm-subject-card bgm-subject-card--skeleton');
assert.equal(loadingState.attributes.role, 'status');
assert.equal(loadingState.children.length, 3);
assert.equal(loadingState.children[0].textContent, '正在从 Bangumi 加载条目信息...');
assert.equal(loadingState.children[1].className, 'bgm-subject-card__poster is-cover-loading');
const loadingContent = loadingState.children[2];
assert.equal(loadingContent.className, 'bgm-subject-card__content');
assert.deepEqual(loadingContent.children.map(child => child.className), [
    'bgm-subject-card__header',
    'bgm-subject-card__title bgm-subject-card__placeholder',
    'bgm-subject-card__subtitle bgm-subject-card__placeholder',
    'bgm-subject-card__summary bgm-subject-card__placeholder',
    'bgm-subject-card__footer'
]);
assert.equal(loadingContent.children[0].children[0].children[0].className, 'bgm-subject-card__type bgm-subject-card__placeholder');
assert.equal(loadingContent.children[4].children[0].className, 'bgm-subject-card__meta bgm-subject-card__placeholder');
assert.equal(loadingContent.children[4].children[1].children.length, 3);

const musicLoadingState = createCardLoadingState('music');
assert.deepEqual(musicLoadingState.children.slice(1).map(child => child.className), [
    'bgm-subject-card__obi',
    'bgm-subject-card__case',
    'bgm-subject-card__content'
]);
assert.equal(musicLoadingState.children[2].children[0].className, 'bgm-subject-card__poster is-cover-loading');
const musicLoadingContent = musicLoadingState.children[3];
assert.equal(musicLoadingContent.children[0].children[0].children[0].className, 'bgm-subject-card__kind bgm-subject-card__placeholder');
assert.equal(musicLoadingContent.children[2].className, 'bgm-subject-card__credit bgm-subject-card__placeholder');
assert.equal(musicLoadingContent.children[4].children[0].className, 'bgm-subject-card__specs bgm-subject-card__placeholder');

const storage = new Map();
sandbox.window.localStorage = {
    getItem: key => (storage.has(key) ? storage.get(key) : null),
    setItem: (key, value) => storage.set(key, String(value))
};
assert.equal(getRememberedSubjectType(501), '');
rememberSubjectType(501, 'music');
assert.equal(getRememberedSubjectType(501), 'music');
for (let id = 1000; id < 1200; id++) rememberSubjectType(id, 'anime');
assert.equal(getRememberedSubjectType(501), '');
assert.equal(getRememberedSubjectType(1199), 'anime');
assert.equal(Object.keys(JSON.parse(storage.get('PandaBangumi:subjectTypes'))).length, 200);
storage.set('PandaBangumi:subjectTypes', '{broken');
assert.equal(getRememberedSubjectType(1199), '');
delete sandbox.window.localStorage;

function normalized(name) {
    const fixture = fixtures[name];
    return JSON.parse(JSON.stringify(normalize(fixture, fixture.id)));
}

const anime = normalized('anime');
assert.equal(anime.typeKey, 'anime');
assert.equal(anime.typeLabel, '动画');
assert.equal(anime.primaryMeta, '12 话');
assert.equal(anime.summary, '第一行 第二行 第三段');
assert.equal(anime.score, '8.2');
assert.equal(anime.ratingCount, 3210);
assert.equal(anime.collectionCount, 4567);
assert.equal(anime.posterUrl, 'https://blog.example/PandaBangumi?type=cover&scope=subject&id=101&v=1234567890abcdef');
assert.deepEqual(anime.tags, ['原创', '科幻', '群像']);

const book = normalized('book');
assert.equal(book.typeKey, 'book');
assert.equal(book.primaryMeta, '9 册');
assert.equal(book.posterUrl, 'https://lain.bgm.tv/pic/cover/l/book.jpg');

const directBook = JSON.parse(JSON.stringify(normalize({
    ...fixtures.book,
    images: { large: 'https://lain.bgm.tv/r/600/pic/cover/l/book.jpg' },
    img_fallback: 'https://lain.bgm.tv/pic/cover/l/book.jpg'
}, fixtures.book.id)));
assert.equal(directBook.posterUrl, 'https://lain.bgm.tv/r/600/pic/cover/l/book.jpg');
assert.equal(directBook.posterFallbackUrl, 'https://lain.bgm.tv/pic/cover/l/book.jpg');

const directPoster = createPosterCard({
    id: 101,
    name: 'Test',
    url: 'https://bgm.tv/subject/101',
    img: 'https://lain.bgm.tv/r/600/pic/cover/l/test.jpg',
    img_fallback: 'https://lain.bgm.tv/pic/cover/l/test.jpg'
}, { type: 'calendar' });
assert.equal(directPoster.dataset.coverUrl, 'https://lain.bgm.tv/r/600/pic/cover/l/test.jpg');
assert.equal(directPoster.dataset.coverFallbackUrl, 'https://lain.bgm.tv/pic/cover/l/test.jpg');

assert.equal(safeImageUrl('https://lain.bgm.tv/pic/cover/l/test.jpg'), 'https://lain.bgm.tv/pic/cover/l/test.jpg');
assert.equal(
    safeImageUrl('https://lain.bgm.tv/pic/cover/l/a"b.jpg?q="1"'),
    'https://lain.bgm.tv/pic/cover/l/a%22b.jpg?q=%221%22'
);
assert.equal(safeImageUrl('https://lain.bgm.tv/pic/cover/l/a"b.jpg').includes('"'), false);
assert.equal(safeImageUrl('http://lain.bgm.tv/pic/cover/l/a b.jpg'), 'http://lain.bgm.tv/pic/cover/l/a%20b.jpg');
assert.equal(safeImageUrl('https://user:pass@lain.bgm.tv/pic/cover/l/test.jpg'), '');
assert.equal(safeImageUrl('javascript:alert(1)'), '');

const customImagePoster = createPosterCard({
    id: 101,
    name: 'Custom',
    url: 'https://bgm.tv/subject/101',
    cover_version: '1234567890abcdef',
    img: 'https://lain.bgm.tv/pic/cover/l/ignored.jpg'
}, {
    type: 'calendar',
    imageUrl: 'https://lain.bgm.tv/pic/cover/l/a"b.jpg'
});
assert.equal(customImagePoster.dataset.coverUrl, 'https://lain.bgm.tv/pic/cover/l/a%22b.jpg');
assert.equal(customImagePoster.dataset.coverFallbackUrl, undefined);

const originalBgmBase = sandbox.window.bgmBase;
try {
    sandbox.window.bgmBase = 'https://blog.example/index.php?route=PandaBangumi';
    assert.equal(
        buildBgmUrl('type=subject&id=101'),
        'https://blog.example/index.php?route=PandaBangumi&type=subject&id=101'
    );
    assert.equal(
        buildCalendarCoverUrl({ id: 101, cover_version: '1234567890abcdef' }),
        'https://blog.example/index.php?route=PandaBangumi&type=cover&id=101&v=1234567890abcdef'
    );
    assert.equal(
        buildCollectionCoverUrl({ id: 101, cover_version: '1234567890abcdef' }, 'watching', 'anime'),
        'https://blog.example/index.php?route=PandaBangumi&type=cover&scope=collection&list=watching&cate=anime&id=101&v=1234567890abcdef'
    );
    assert.equal(
        buildSubjectCoverUrl({ cover_version: '1234567890abcdef' }, 101),
        'https://blog.example/index.php?route=PandaBangumi&type=cover&scope=subject&id=101&v=1234567890abcdef'
    );
} finally {
    sandbox.window.bgmBase = originalBgmBase;
}

const dateOffset = days => {
    const date = new Date();
    date.setDate(date.getDate() + days);
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
};
assert.equal(getAirDateBadge(dateOffset(3)), '即将开播');
assert.equal(getAirDateBadge(dateOffset(0)), '新开播');
assert.equal(getAirDateBadge(dateOffset(-6)), '新开播');
assert.equal(getAirDateBadge(dateOffset(-30)), '');
assert.equal(getAirDateBadge(dateOffset(30)), '');
assert.equal(getAirDateBadge('2026-13'), '');
assert.equal(formatWatcherText(2376), '2376 人在看');
assert.equal(formatWatcherText(14230), '1.4 万人在看');
assert.equal(formatWatcherText(20000), '2 万人在看');

const findByClass = (element, className) => {
    if (element.className.split(/\s+/).includes(className)) return element;
    for (const child of element.children) {
        const found = findByClass(child, className);
        if (found) return found;
    }
    return null;
};
const calendarPoster = createPosterCard({
    id: 302, name: 'Popular', url: 'https://bgm.tv/subject/302', score: 7.5, doing: 14230, air_date: dateOffset(-1)
}, { type: 'calendar' });
assert.equal(findByClass(calendarPoster, 'bgm-poster-card__badge').textContent, '新开播');
assert.equal(findByClass(calendarPoster, 'bgm-poster-card__score').textContent, '★ 7.5');
assert.equal(findByClass(calendarPoster, 'bgm-poster-card__meta').textContent, '1.4 万人在看');
assert.equal(findByClass(calendarPoster, 'bgm-poster-card__progress-track'), null);

const watchingPoster = createPosterCard({
    id: 302, name: 'Popular', url: 'https://bgm.tv/subject/302', score: 0, doing: 50, status: 4, count: 12
}, { type: 'calendar', showProgress: true });
assert.equal(findByClass(watchingPoster, 'bgm-poster-card__badge'), null);
assert.equal(findByClass(watchingPoster, 'bgm-poster-card__score'), null);
assert.deepEqual(findByClass(watchingPoster, 'bgm-poster-card__stats').children.map(child => child.textContent), [
    '4 / 12',
    '50 人在看'
]);
assert.equal(findByClass(watchingPoster, 'bgm-poster-card__progress-bar').style.width, '33.33333333333333%');

const unwatchedPoster = createPosterCard({
    id: 303, name: 'Quiet', url: 'https://bgm.tv/subject/303', doing: 0, status: 1, count: 12
}, { type: 'calendar', showProgress: true });
assert.equal(findByClass(unwatchedPoster, 'bgm-poster-card__stats'), null);
assert.equal(findByClass(unwatchedPoster, 'bgm-poster-card__meta'), null);
assert.equal(findByClass(unwatchedPoster, 'bgm-poster-card__progress-text').textContent, '1 / 12');

const game = normalized('game');
assert.equal(game.typeKey, 'game');
assert.equal(game.primaryMeta, 'Nintendo Switch、PC');

const real = normalized('real');
assert.equal(real.typeKey, 'real');
assert.equal(real.primaryMeta, '24 集');

const music = normalized('music');
assert.equal(music.typeKey, 'music');
assert.equal(music.typeLabel, '音乐');
assert.equal(music.primaryMeta, '44 曲');
assert.equal(music.secondaryMeta, '2 碟');
assert.equal(music.musicCredit, '作曲 松本文紀(szak) / ピクセルビー');
assert.equal(music.musicCreditLabel, 'COMPOSER');
assert.equal(music.musicCreditValue, '松本文紀(szak) / ピクセルビー');

const unknown = normalized('unknown');
assert.equal(unknown.typeKey, 'unknown');
assert.equal(unknown.typeLabel, '条目');

const missing = normalized('missing');
assert.equal(missing.typeKey, 'book');
assert.equal(missing.title, '未命名条目');
assert.equal(missing.date, '');
assert.equal(missing.score, '暂无评分');
assert.equal(missing.hasScore, false);
assert.equal(missing.ratingCount, null);
assert.equal(missing.collectionCount, null);
assert.equal(missing.primaryMeta, '');
assert.equal(missing.secondaryMeta, '');
assert.equal(missing.musicCredit, '');
assert.equal(missing.musicCreditLabel, '');
assert.equal(missing.musicCreditValue, '');
assert.deepEqual(missing.tags, []);

const neutralPixels = new Uint8ClampedArray([
    255, 255, 255, 255,
    32, 32, 32, 255,
    128, 128, 128, 255
]);
assert.equal(pickMusicObiColor(neutralPixels), '');

const representativePixels = new Uint8ClampedArray([
    248, 248, 248, 255,
    63, 83, 141, 255,
    64, 82, 138, 255,
    150, 72, 54, 255
]);
const representativeColor = pickMusicObiColor(representativePixels);
assert.match(representativeColor, /^hsl\(22\d, /);

const colorParts = representativeColor.match(/[\d.]+/g).map(Number);
const colorRgb = hslToRgb(colorParts[0], colorParts[1] / 100, colorParts[2] / 100);
const whiteContrast = 1.05 / (relativeLuminance(colorRgb[0], colorRgb[1], colorRgb[2]) + 0.05);
assert.ok(whiteContrast >= 4.5);

const collectionTypes = {
    anime: ['watching', 'watched'],
    real: ['watching', 'watched'],
    book: ['reading', 'read'],
    game: ['playing', 'played'],
    music: ['listening', 'listened']
};
Object.entries(collectionTypes).forEach(([category, [active, completed]]) => {
    assert.equal(normalizeCollection(active, category), active);
    assert.equal(normalizeCollection(completed, category), completed);
    assert.equal(isCompletedCollection(active, category), false);
    assert.equal(isCompletedCollection(completed, category), true);
});

assert.equal(shouldShowProgress('calendar', 'anime', true), false);
assert.equal(shouldShowProgress('watching', 'anime', true), true);
assert.equal(shouldShowProgress('watched', 'anime', true), false);
assert.equal(shouldShowProgress('playing', 'game', true), false);

const missingCard = new FakeElement();
renderCardError(missingCard, 404, { code: 'not_found' });
assert.equal(missingCard.children[0].children[0].textContent, '未找到 Subject ID (404)。');
assert.equal(missingCard.children[0].children[1].textContent, '重新加载');

const failedCard = new FakeElement();
renderCardError(failedCard, 500, { code: 'refresh_failed' });
assert.equal(failedCard.children[0].children[0].textContent, '暂时无法加载条目信息。');
assert.equal(failedCard.children[0].children[1].textContent, '重新加载');

const calendarScrollCalls = [];
const calendarTabs = {
    clientWidth: 300,
    scrollWidth: 700,
    scrollLeft: 100,
    getBoundingClientRect: () => ({ left: 50 }),
    scrollTo: options => calendarScrollCalls.push(options)
};
centerCalendarTab(calendarTabs, {
    getBoundingClientRect: () => ({ left: 400, width: 80 })
});
assert.deepEqual(JSON.parse(JSON.stringify(calendarScrollCalls)), [{ left: 340, behavior: 'smooth' }]);

centerCalendarTab({
    clientWidth: 300,
    scrollWidth: 300,
    scrollLeft: 0,
    getBoundingClientRect: () => ({ left: 0 }),
    scrollTo: () => calendarScrollCalls.push('no-overflow')
}, {
    getBoundingClientRect: () => ({ left: 0, width: 80 })
});
assert.equal(calendarScrollCalls.length, 1);

const fallbackTabs = {
    clientWidth: 200,
    scrollWidth: 500,
    scrollLeft: 20,
    getBoundingClientRect: () => ({ left: 40 })
};
centerCalendarTab(fallbackTabs, {
    getBoundingClientRect: () => ({ left: 0, width: 80 })
});
assert.equal(fallbackTabs.scrollLeft, 0);

async function testRequestQueue() {
    const queue = createRequestQueue(2);
    const started = [];
    const releases = {};
    const task = name => queue.enqueue(() => new Promise(resolve => {
        started.push(name);
        releases[name] = resolve;
    }));

    const first = task('first');
    const second = task('second');
    const third = task('third');
    await Promise.resolve();
    assert.deepEqual(started, ['first', 'second']);
    assert.deepEqual(JSON.parse(JSON.stringify(queue.stats())), { active: 2, waiting: 1 });
    releases.first();
    await first;
    await Promise.resolve();
    await Promise.resolve();
    assert.deepEqual(started, ['first', 'second', 'third']);
    releases.second();
    releases.third();
    await Promise.all([second, third]);
    assert.deepEqual(JSON.parse(JSON.stringify(queue.stats())), { active: 0, waiting: 0 });

    const pjaxQueue = createRequestQueue(1);
    sandbox.window.PandaBangumi.requestQueue = pjaxQueue;
    const activeController = createRequestController();
    const waitingController = createRequestController();
    const active = pjaxQueue.enqueue(() => new Promise((resolve, reject) => {
        activeController.signal.addEventListener('abort', () => {
            const error = new Error('aborted');
            error.name = 'AbortError';
            reject(error);
        }, { once: true });
    }), activeController.signal);
    const waiting = pjaxQueue.enqueue(() => Promise.resolve(), waitingController.signal);
    await Promise.resolve();
    abortPendingRequests();
    await assert.rejects(active, error => error.name === 'AbortError');
    await assert.rejects(waiting, error => error.name === 'AbortError');
    await Promise.resolve();
    assert.deepEqual(JSON.parse(JSON.stringify(pjaxQueue.stats())), { active: 0, waiting: 0 });
}

function fakeResponse(status, data = {}, retryAfter = '') {
    return {
        ok: status >= 200 && status < 300,
        status,
        headers: { get: name => name === 'Retry-After' ? retryAfter : null },
        json: async () => data
    };
}

async function testRequestRetries() {
    sandbox.window.PandaBangumi.requestQueue = createRequestQueue(2);
    let calls = 0;
    sandbox.fetch = async () => {
        calls++;
        return calls === 1
            ? fakeResponse(429, {}, '0')
            : fakeResponse(200, { ok: true });
    };
    const recovered = await fetchJson(
        'https://blog.example/PandaBangumi?type=calendar',
        new AbortController().signal
    );
    assert.deepEqual(JSON.parse(JSON.stringify(recovered)), { ok: true });
    assert.equal(calls, 2);

    calls = 0;
    sandbox.fetch = async () => {
        calls++;
        return fakeResponse(503, { error: 'refresh_failed', retry_after: 30 });
    };
    await assert.rejects(
        fetchJson('https://blog.example/PandaBangumi?type=calendar', new AbortController().signal),
        error => error.status === 503
            && error.code === 'refresh_failed'
            && error.retryAfter === 30
    );
    assert.equal(calls, 1);

    calls = 0;
    sandbox.fetch = async () => {
        calls++;
        return fakeResponse(404, { error: 'not_found' });
    };
    await assert.rejects(
        fetchJson('https://blog.example/PandaBangumi?type=subject&id=404', new AbortController().signal),
        error => error.status === 404 && error.code === 'not_found'
    );
    assert.equal(calls, 1);

    calls = 0;
    sandbox.fetch = async () => {
        calls++;
        return fakeResponse(429, {}, '0');
    };
    await assert.rejects(
        fetchJson('https://blog.example/PandaBangumi?type=calendar', new AbortController().signal),
        error => error.status === 429
    );
    assert.equal(calls, 3);

    calls = 0;
    sandbox.fetch = async () => {
        calls++;
        return fakeResponse(429, {}, '1');
    };
    const controller = new AbortController();
    const abortedRetry = fetchJson(
        'https://blog.example/PandaBangumi?type=calendar',
        controller.signal
    );
    await new Promise(resolve => setImmediate(resolve));
    controller.abort();
    await assert.rejects(abortedRetry, error => error.name === 'AbortError');
    assert.equal(calls, 1);
}

async function testLocalCoverRetry() {
    const originalSetTimeout = sandbox.setTimeout;
    const originalClearTimeout = sandbox.clearTimeout;
    sandbox.setTimeout = callback => {
        Promise.resolve().then(callback);
        return 1;
    };
    sandbox.clearTimeout = () => {};

    class FakeImage {
        constructor(failures) {
            this.failures = failures;
            this.attempts = 0;
            this.onload = null;
            this.onerror = null;
        }

        set src(value) {
            this.attempts++;
            const attempt = this.attempts;
            Promise.resolve().then(() => {
                const callback = attempt <= this.failures ? this.onerror : this.onload;
                if (callback) callback();
            });
        }

        removeAttribute() {}
    }

    try {
        sandbox.window.PandaBangumi.requestQueue = createRequestQueue(2);
        const localImage = new FakeImage(1);
        await loadImageResource(
            localImage,
            'https://blog.example/PandaBangumi?type=cover&id=101&v=1234567890abcdef',
            new AbortController().signal
        );
        assert.equal(localImage.attempts, 2);

        const externalImage = new FakeImage(1);
        await assert.rejects(loadImageResource(
            externalImage,
            'https://lain.bgm.tv/pic/cover/l/test.jpg',
            new AbortController().signal
        ));
        assert.equal(externalImage.attempts, 1);
    } finally {
        sandbox.setTimeout = originalSetTimeout;
        sandbox.clearTimeout = originalClearTimeout;
    }
}

async function testExternalCoverFallback() {
    class FakeFallbackImage {
        constructor() {
            this.urls = [];
            this.onload = null;
            this.onerror = null;
        }

        set src(value) {
            this.urls.push(value);
            Promise.resolve().then(() => {
                const callback = value.includes('/r/600/') ? this.onerror : this.onload;
                if (callback) callback();
            });
        }

        removeAttribute() {}
    }

    const image = new FakeFallbackImage();
    const loadedUrl = await loadImageWithFallback(
        image,
        'https://lain.bgm.tv/r/600/pic/cover/l/test.jpg',
        'https://lain.bgm.tv/pic/cover/l/test.jpg',
        new AbortController().signal
    );
    assert.equal(loadedUrl, 'https://lain.bgm.tv/pic/cover/l/test.jpg');
    assert.deepEqual(image.urls, [
        'https://lain.bgm.tv/r/600/pic/cover/l/test.jpg',
        'https://lain.bgm.tv/pic/cover/l/test.jpg'
    ]);
}

async function testQueryBgmBaseRequests() {
    const previousBgmBase = sandbox.window.bgmBase;
    const previousFetch = sandbox.fetch;
    const previousRAF = sandbox.window.requestAnimationFrame;
    const previousMatchMedia = sandbox.window.matchMedia;
    const previousObserver = sandbox.window.IntersectionObserver;
    const previousGlobalObserver = sandbox.IntersectionObserver;
    const requestedUrls = [];

    sandbox.window.bgmBase = 'https://blog.example/index.php?route=PandaBangumi';
    sandbox.window.PandaBangumi.requestQueue = createRequestQueue(2);
    sandbox.window.requestAnimationFrame = callback => {
        callback();
        return 1;
    };
    sandbox.window.matchMedia = () => ({ matches: true });
    class FakeIntersectionObserver {
        observe() {}
        unobserve() {}
        disconnect() {}
    }
    sandbox.window.IntersectionObserver = FakeIntersectionObserver;
    sandbox.IntersectionObserver = FakeIntersectionObserver;

    try {
        sandbox.fetch = async url => {
            requestedUrls.push(url);
            if (url.includes('type=calendar')) {
                return fakeResponse(200, [{
                    id: 1,
                    items: [{
                        id: 101,
                        name: 'Calendar Item',
                        url: 'javascript:alert(1)',
                        cover_version: '1234567890abcdef'
                    }]
                }]);
            }
            return fakeResponse(404, { error: 'not_found' });
        };

        const cardElement = new FakeElement();
        await renderCard(101, cardElement);

        const calContainer = new FakeElement();
        calContainer.setAttribute('data-filter', 'watching');
        let renderedPanels = null;
        const originalCreateElement = sandbox.document.createElement;
        sandbox.document.createElement = tagName => {
            const el = originalCreateElement(tagName);
            el.replaceWith = replacement => {
                if (el.className === 'bgm-calendar-skeleton') {
                    renderedPanels = replacement;
                }
            };
            return el;
        };
        try {
            await loadCalendar(calContainer);
        } finally {
            sandbox.document.createElement = originalCreateElement;
        }
        const mondayCard = renderedPanels.children[0].children[0];
        assert.equal(mondayCard.href, 'https://bgm.tv/');
        assert.equal(
            mondayCard.dataset.coverUrl,
            'https://blog.example/index.php?route=PandaBangumi&type=cover&id=101&v=1234567890abcdef'
        );

        const listEl = new FakeElement();
        listEl.className = 'bgm-collection';
        listEl.dataset.cate = 'anime';
        listEl.dataset.type = 'watching';
        listEl.dataset.bgmOffset = '0';
        const action = new FakeButtonElement();
        action.closest = selector => (selector === '.bgm-collection' ? listEl : null);
        await loadMoreBgm(action);

        assert.deepEqual(requestedUrls, [
            'https://blog.example/index.php?route=PandaBangumi&type=subject&id=101',
            'https://blog.example/index.php?route=PandaBangumi&type=calendar&filter=watching',
            'https://blog.example/index.php?route=PandaBangumi&from=0&type=watching&cate=anime'
        ]);
    } finally {
        sandbox.window.bgmBase = previousBgmBase;
        sandbox.fetch = previousFetch;
        if (previousRAF === undefined) delete sandbox.window.requestAnimationFrame;
        else sandbox.window.requestAnimationFrame = previousRAF;
        if (previousMatchMedia === undefined) delete sandbox.window.matchMedia;
        else sandbox.window.matchMedia = previousMatchMedia;
        if (previousObserver === undefined) delete sandbox.window.IntersectionObserver;
        else sandbox.window.IntersectionObserver = previousObserver;
        if (previousGlobalObserver === undefined) delete sandbox.IntersectionObserver;
        else sandbox.IntersectionObserver = previousGlobalObserver;
        sandbox.window.PandaBangumi.coverObserver = null;
    }
}

async function runAsyncTests() {
    await testRequestQueue();
    await testRequestRetries();
    await testLocalCoverRetry();
    await testExternalCoverFallback();
    await testQueryBgmBaseRequests();
}

runAsyncTests().then(() => {
    process.stdout.write('7 subject card fixtures, 2 error states, 10 collection type mappings, 4 progress cases, 3 palette checks, calendar scroll, request queue, and retry checks passed\n');
}).catch(error => {
    console.error(error);
    process.exitCode = 1;
});
