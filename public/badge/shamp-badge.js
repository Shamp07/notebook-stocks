/**
 * <shamp-badge project="notebook-stocks"></shamp-badge>
 *
 * Shamp Project 제품들이 함께 쓰는 뱃지. 누르면 그해의 프로젝트 목록과 블로그, GitHub 링크가 열린다.
 * 연도와 목록은 옆의 projects.json 한 곳에서 관리한다.
 * 최근에 출시한 프로젝트가 있으면 빨간 숫자와 말풍선으로 알리고, 목록을 열면 그 브라우저에서는 끈다.
 *
 * 속성
 * - project: projects.json에 적은 지금 제품의 id
 * - compact: 좁은 화면(560px 이하)에서 "Shamp Project" 글자를 숨긴다
 *
 * 제품에 맞게 바꿀 수 있는 CSS 변수
 * --shamp-badge-ink, --shamp-badge-surface, --shamp-badge-line, --shamp-badge-radius
 */

const DATA_URL = new URL('./projects.json', import.meta.url)
const DEFAULT_YEAR = 2027
const DEFAULT_LINKS = [
  { name: '블로그', url: 'https://shamp.kr' },
  { name: 'GitHub', url: 'https://github.com/Shamp07' },
]
/** projects.json의 status */
const STATUS = { live: '운영 중', building: '작업 중', new: '최근 출시' }
/** 출시한 날부터 새 프로젝트로 알리는 기간 */
const NEW_DAYS = 30
const DAY = 24 * 60 * 60 * 1000
/** 목록을 열어 확인한 프로젝트 */
const SEEN_KEY = 'shamp-badge:seen'
/** 말풍선만 닫은 프로젝트. 빨간 숫자는 남는다 */
const CLOSED_KEY = 'shamp-badge:closed'
/** 화면 끝과 목록, 말풍선 사이의 최소 간격 */
const EDGE = 16

const MARK = `<svg viewBox="0 0 32 32" aria-hidden="true"><circle cx="16" cy="16" r="16" fill="var(--_ink)"/><path fill="var(--_surface)" d="M8.78592 16.5874C10.2354 18.7872 13.2202 19.401 15.4201 17.9513L16.1281 17.4893L16.1275 14.8335L14.2431 16.0752C13.0607 16.8541 11.4552 16.5241 10.6761 15.3417C9.89703 14.1595 10.2272 12.5536 11.4094 11.7745L16.1281 8.65587V6L10.1499 9.95269C7.94999 11.4024 7.33625 14.3874 8.78592 16.5874ZM21.5921 14.324C22.3677 15.5062 22.039 17.1121 20.862 17.8912L16.1281 21.0098V23.1029V26.5L18.3564 25.0453L18.355 22.2024L22.116 19.713C24.306 18.2632 24.9168 15.2782 23.4739 13.0783C22.0307 10.8784 19.0593 10.2646 16.8695 11.7144L16.1281 12.1763V14.8322L18.0413 13.5904C19.2183 12.8116 20.8166 13.1416 21.5921 14.324Z"/></svg>`

const STYLE = `
:host {
  --_ink: var(--shamp-badge-ink, #24262b);
  --_surface: var(--shamp-badge-surface, #fff);
  --_line: var(--shamp-badge-line, color-mix(in srgb, var(--_ink) 30%, transparent));
  --_radius: var(--shamp-badge-radius, 999px);
  position: relative;
  display: inline-block;
  color: var(--_ink);
  font: 500 14px/1.4 inherit;
  font-family: inherit;
}
* { box-sizing: border-box; }
svg { width: 22px; height: 22px; flex: none; display: block; }
.badge {
  position: relative;
  display: inline-flex; align-items: center; gap: 8px;
  min-height: 36px; padding: 6px 14px 6px 7px;
  border: 1px solid var(--_line); border-radius: var(--_radius);
  background: var(--_surface); color: inherit; font: inherit; white-space: nowrap; cursor: pointer;
}
.badge:hover, .badge[aria-expanded='true'] { border-color: var(--_ink); }
:is(button, a):focus-visible { outline: 2px solid var(--_ink); outline-offset: 2px; }
b { font-weight: 700; }
.panel {
  position: absolute; z-index: 1001; top: calc(100% + 8px); left: 0;
  width: min(300px, calc(100vw - 32px)); padding: 8px;
  border: 1px solid var(--_ink); border-radius: 10px;
  background: var(--_surface); box-shadow: 0 10px 30px rgb(0 0 0 / 16%);
}
.panel.up { top: auto; bottom: calc(100% + 8px); }
[hidden] { display: none !important; }
.count {
  position: absolute; top: -7px; right: -5px;
  min-width: 20px; height: 20px; padding: 0 5px; border-radius: 10px;
  background: #d02f2c; box-shadow: 0 0 0 2px var(--_surface); color: #fff;
  font-size: 12px; font-weight: 700; line-height: 20px; text-align: center;
}
.teaser {
  position: absolute; z-index: 1000; top: calc(100% + 10px); left: 0;
  display: flex; align-items: center; width: max-content; max-width: calc(100vw - 32px);
  border-radius: 10px; background: var(--_ink); color: var(--_surface);
  box-shadow: 0 6px 20px rgb(0 0 0 / 18%); animation: teaser .3s ease-out;
}
.teaser::before {
  content: ''; position: absolute; top: -5px; left: var(--_tip, 24px);
  width: 12px; height: 12px; margin-left: -6px;
  background: inherit; border-radius: 2px; transform: rotate(45deg);
}
.teaser button {
  position: relative; min-height: 40px; border: 0; border-radius: 10px;
  background: none; color: inherit; font: inherit; cursor: pointer;
}
.teaser button:focus-visible { outline-color: var(--_surface); outline-offset: -4px; }
.teaser .open { padding: 8px 4px 8px 14px; text-align: left; }
.teaser .open:hover { text-decoration: underline; text-underline-offset: 3px; }
.teaser .close { flex: none; width: 40px; padding: 0; font-size: 18px; line-height: 1; }
@keyframes teaser { from { opacity: 0; transform: translateY(-6px); } }
@media (prefers-reduced-motion: reduce) { .teaser { animation: none; } }
p { margin: 6px 10px 8px; font-size: 13px; opacity: .75; }
ul { margin: 0; padding: 0; list-style: none; }
a { display: block; padding: 9px 10px; border-radius: 6px; color: inherit; text-decoration: none; }
a:hover { background: color-mix(in srgb, var(--_ink) 8%, transparent); }
a strong { font-weight: 700; }
.title { display: flex; align-items: center; justify-content: space-between; gap: 12px; }
.status {
  display: inline-flex; align-items: center; gap: 5px; flex: none;
  padding: 1px 8px; border: 1px solid var(--_line); border-radius: 999px;
  font-size: 12px; font-weight: 500;
}
.status::before { content: ''; width: 7px; height: 7px; border-radius: 50%; }
.live::before { background: #1c8a4e; }
.building { border-style: dashed; }
.building::before { border: 2px solid #c77700; }
.new { border-color: transparent; background: #d02f2c; color: #fff; }
.new::before { display: none; }
a small { font-size: 13px; opacity: .75; word-break: keep-all; }
.go { display: block; margin-top: 4px; font-size: 13px; font-weight: 700; }
li.fresh a { background: color-mix(in srgb, var(--_ink) 6%, transparent); }
li.fresh a:hover { background: color-mix(in srgb, var(--_ink) 12%, transparent); }
.links { display: flex; margin-top: 6px; padding-top: 6px; border-top: 1px solid var(--_line); }
.links a { flex: 1; text-align: center; font-size: 13px; font-weight: 500; }
.links a + a { margin-left: 6px; }
@media (max-width: 560px) { :host([compact]) .word { display: none; } }
`

let request

function loadProjects() {
  request ??= fetch(DATA_URL).then((response) => {
    if (!response.ok) throw new Error(`projects.json: ${response.status}`)
    return response.json()
  })
  return request
}

/** 저장소를 막아 둔 브라우저에서는 기억하지 않을 뿐, 뱃지는 그대로 쓸 수 있다. */
function readIds(key) {
  try {
    const ids = JSON.parse(localStorage.getItem(key) ?? '[]')
    return Array.isArray(ids) ? ids : []
  } catch {
    return []
  }
}

function addIds(key, ids) {
  try {
    localStorage.setItem(key, JSON.stringify([...new Set([...readIds(key), ...ids])]))
  } catch {
    // 위와 같다.
  }
}

function isNew({ launchedAt }) {
  const age = Date.now() - Date.parse(`${launchedAt}T00:00:00+09:00`)
  return age >= 0 && age < NEW_DAYS * DAY
}

function createLink(url, title, note, status) {
  const link = document.createElement('a')
  link.href = url
  const strong = document.createElement('strong')
  strong.textContent = title
  const line = document.createElement('span')
  line.className = 'title'
  line.append(strong)
  if (Object.hasOwn(STATUS, status)) {
    const mark = document.createElement('span')
    mark.className = `status ${status}`
    mark.textContent = STATUS[status]
    line.append(mark)
  }
  link.append(line)
  if (note) {
    const small = document.createElement('small')
    small.textContent = note
    link.append(small)
  }
  return link
}

class ShampBadge extends HTMLElement {
  #button
  #panel
  #count
  #teaser
  #label = `Shamp Project ${DEFAULT_YEAR}, 프로젝트 목록`
  /** 아직 목록을 열어 확인하지 않은 새 프로젝트 */
  #unseen = []
  #listeners

  constructor() {
    super()
    const root = this.attachShadow({ mode: 'open' })
    root.innerHTML = `<style>${STYLE}</style>
      <button class="badge" type="button" aria-expanded="false" aria-controls="panel" aria-label="${this.#label}">
        ${MARK}<span><span class="word">Shamp Project </span><b>${DEFAULT_YEAR}</b></span>
        <span class="count" hidden></span>
      </button>
      <div class="teaser" hidden>
        <button class="open" type="button"></button>
        <button class="close" type="button" aria-label="알림 닫기">×</button>
      </div>
      <div class="panel" id="panel" hidden></div>`
    this.#button = root.querySelector('.badge')
    this.#panel = root.querySelector('.panel')
    this.#count = root.querySelector('.count')
    this.#teaser = root.querySelector('.teaser')
    this.#button.addEventListener('click', () => {
      this.#toggle(this.#panel.hidden)
    })
    this.#teaser.querySelector('.open').addEventListener('click', () => {
      this.#button.focus()
      this.#toggle(true)
    })
    this.#teaser.querySelector('.close').addEventListener('click', () => {
      addIds(
        CLOSED_KEY,
        this.#unseen.map(({ id }) => id),
      )
      this.#button.focus()
      this.#teaser.hidden = true
    })
  }

  connectedCallback() {
    this.#listeners = new AbortController()
    const { signal } = this.#listeners
    document.addEventListener(
      'pointerdown',
      (event) => {
        if (!event.composedPath().includes(this)) this.#toggle(false)
      },
      { signal },
    )
    this.addEventListener(
      'keydown',
      (event) => {
        if (event.key !== 'Escape' || this.#panel.hidden) return
        this.#toggle(false)
        this.#button.focus()
      },
      { signal },
    )
    this.addEventListener(
      'focusout',
      (event) => {
        if (event.relatedTarget && event.relatedTarget !== this) this.#toggle(false)
      },
      { signal },
    )
    window.addEventListener('resize', () => this.#place(), { signal })
    void this.#render()
  }

  disconnectedCallback() {
    this.#listeners?.abort()
  }

  #toggle(open) {
    this.#panel.hidden = !open
    this.#button.setAttribute('aria-expanded', String(open))
    if (!open) return
    this.#markSeen()
    this.#place()
  }

  /** 목록과 말풍선이 화면 밖으로 나가지 않게 옆으로 민다. */
  #place() {
    const box = this.#button.getBoundingClientRect()
    const screen = document.documentElement.clientWidth
    for (const layer of [this.#panel, this.#teaser]) {
      if (layer.hidden) continue
      const start = Math.max(EDGE, Math.min(box.left, screen - EDGE - layer.offsetWidth))
      layer.style.left = `${start - box.left}px`
      layer.style.setProperty('--_tip', `${box.left + box.width / 2 - start}px`)
    }
    this.#panel.classList.toggle('up', box.bottom + 260 > window.innerHeight && box.top > 260)
  }

  #markSeen() {
    if (this.#unseen.length === 0) return
    addIds(
      SEEN_KEY,
      this.#unseen.map(({ id }) => id),
    )
    this.#unseen = []
    this.#notify()
  }

  #notify() {
    const count = this.#unseen.length
    this.#count.textContent = count
    this.#count.hidden = count === 0
    this.#button.setAttribute(
      'aria-label',
      count === 0 ? this.#label : `${this.#label}, 새 소식 ${count}개`,
    )
    const closed = readIds(CLOSED_KEY)
    const news = this.#unseen.find(({ id }) => !closed.includes(id))
    this.#teaser.hidden = !news
    if (!news) return
    this.#teaser.querySelector('.open').textContent =
      news.launchMessage ?? `새 프로젝트: ${news.name}`
    this.#place()
  }

  async #render() {
    let data = { year: DEFAULT_YEAR, links: DEFAULT_LINKS, projects: [] }
    try {
      data = await loadProjects()
    } catch {
      // 목록을 못 불러와도 뱃지와 블로그, GitHub 링크는 남긴다.
    }
    const current = this.getAttribute('project')
    this.#button.querySelector('b').textContent = data.year
    this.#label = `Shamp Project ${data.year}, 프로젝트 목록`

    const intro = document.createElement('p')
    intro.textContent = `Shamp의 ${data.year}년 작업실`
    const list = document.createElement('ul')
    const fresh = data.projects.filter((project) => project.id !== current && isNew(project))
    for (const project of data.projects) {
      const here = project.id === current
      const isFresh = fresh.includes(project)
      const link = createLink(
        project.url,
        project.name,
        here ? '지금 보고 있는 프로젝트' : project.description,
        isFresh ? 'new' : project.status,
      )
      if (here) link.setAttribute('aria-current', 'true')
      const item = document.createElement('li')
      if (isFresh) {
        item.className = 'fresh'
        const go = document.createElement('span')
        go.className = 'go'
        go.textContent = '구경하러 가기 →'
        link.append(go)
      }
      item.append(link)
      list.append(item)
    }
    const links = document.createElement('div')
    links.className = 'links'
    for (const { name, url } of data.links ?? DEFAULT_LINKS) {
      const link = document.createElement('a')
      link.href = url
      link.textContent = name
      links.append(link)
    }
    this.#panel.replaceChildren(intro, list, links)

    const seen = readIds(SEEN_KEY)
    this.#unseen = fresh.filter(({ id }) => !seen.includes(id))
    this.#notify()
    // 목록을 받기 전에 이미 열었다면 확인한 것으로 본다.
    if (!this.#panel.hidden) this.#markSeen()
  }
}

if (!customElements.get('shamp-badge')) customElements.define('shamp-badge', ShampBadge)
