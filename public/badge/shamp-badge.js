/**
 * <shamp-badge project="notebook-stocks"></shamp-badge>
 *
 * Shamp Project 제품들이 함께 쓰는 뱃지. 누르면 같은 해에 만든 프로젝트 목록이 열린다.
 * 연도와 목록은 옆의 projects.json 한 곳에서 관리한다.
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
const DEFAULT_HOME = 'https://github.com/Shamp07'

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
button {
  display: inline-flex; align-items: center; gap: 8px;
  min-height: 36px; padding: 6px 14px 6px 7px;
  border: 1px solid var(--_line); border-radius: var(--_radius);
  background: var(--_surface); color: inherit; font: inherit; white-space: nowrap; cursor: pointer;
}
button:hover, button[aria-expanded='true'] { border-color: var(--_ink); }
:is(button, a):focus-visible { outline: 2px solid var(--_ink); outline-offset: 2px; }
b { font-weight: 700; }
.panel {
  position: absolute; z-index: 1000; top: calc(100% + 8px); left: 0;
  width: min(300px, calc(100vw - 32px)); padding: 8px;
  border: 1px solid var(--_ink); border-radius: 10px;
  background: var(--_surface); box-shadow: 0 10px 30px rgb(0 0 0 / 16%);
}
.panel.end { left: auto; right: 0; }
.panel.up { top: auto; bottom: calc(100% + 8px); }
.panel[hidden] { display: none; }
p { margin: 6px 10px 8px; font-size: 13px; opacity: .75; }
ul { margin: 0; padding: 0; list-style: none; }
a { display: block; padding: 9px 10px; border-radius: 6px; color: inherit; text-decoration: none; }
a:hover { background: color-mix(in srgb, var(--_ink) 8%, transparent); }
a strong { display: block; font-weight: 700; }
a small { font-size: 13px; opacity: .75; }
.home { margin-top: 6px; border-top: 1px solid var(--_line); border-radius: 0 0 6px 6px; font-size: 13px; }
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

function createLink(url, title, note) {
  const link = document.createElement('a')
  link.href = url
  const strong = document.createElement('strong')
  strong.textContent = title
  link.append(strong)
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
  #listeners

  constructor() {
    super()
    const root = this.attachShadow({ mode: 'open' })
    root.innerHTML = `<style>${STYLE}</style>
      <button type="button" aria-expanded="false" aria-controls="panel" aria-label="Shamp Project ${DEFAULT_YEAR}, 프로젝트 목록">
        ${MARK}<span><span class="word">Shamp Project </span><b>${DEFAULT_YEAR}</b></span>
      </button>
      <div class="panel" id="panel" hidden></div>`
    this.#button = root.querySelector('button')
    this.#panel = root.querySelector('.panel')
    this.#button.addEventListener('click', () => {
      this.#toggle(this.#panel.hidden)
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
    void this.#render()
  }

  disconnectedCallback() {
    this.#listeners?.abort()
  }

  #toggle(open) {
    this.#panel.hidden = !open
    this.#button.setAttribute('aria-expanded', String(open))
    if (!open) return
    const box = this.#button.getBoundingClientRect()
    this.#panel.classList.toggle('end', box.left + box.width / 2 > window.innerWidth / 2)
    this.#panel.classList.toggle('up', box.bottom + 260 > window.innerHeight && box.top > 260)
  }

  async #render() {
    let data = { year: DEFAULT_YEAR, home: DEFAULT_HOME, projects: [] }
    try {
      data = await loadProjects()
    } catch {
      // 목록을 못 불러와도 뱃지와 소개 링크는 남긴다.
    }
    const current = this.getAttribute('project')
    this.#button.querySelector('b').textContent = data.year
    this.#button.setAttribute('aria-label', `Shamp Project ${data.year}, 프로젝트 목록`)

    const intro = document.createElement('p')
    intro.textContent = `Shamp가 ${data.year}년에 만든 것들`
    const list = document.createElement('ul')
    for (const project of data.projects) {
      const here = project.id === current
      const link = createLink(
        project.url,
        project.name,
        here ? '지금 보고 있는 프로젝트' : project.description,
      )
      if (here) link.setAttribute('aria-current', 'true')
      const item = document.createElement('li')
      item.append(link)
      list.append(item)
    }
    const home = document.createElement('a')
    home.className = 'home'
    home.href = data.home
    home.textContent = 'GitHub에서 Shamp07 보기'
    this.#panel.replaceChildren(intro, list, home)
  }
}

if (!customElements.get('shamp-badge')) customElements.define('shamp-badge', ShampBadge)
