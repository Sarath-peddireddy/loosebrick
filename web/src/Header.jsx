// the bar at the top of every page. links are plain words, and the page you are on is underlined
const PAGES = [['runs', 'Agent runs'], ['graph', 'Context graph'], ['docs', 'Docs']];

export default function Header({ page, children }) {
  return (
    <header className="lb-bar">
      <a href="#/home" aria-label="Loosebrick home" className="lb-brand">
        <svg aria-hidden="true" width="36" height="29" viewBox="0 0 40 32">
          <rect x="1" y="20" width="18" height="11" rx="2.5" fill="currentColor" />
          <rect x="21" y="20" width="18" height="11" rx="2.5" fill="currentColor" />
          <rect x="11" y="5" width="18" height="11" rx="2.5" fill="#ff8a4c" transform="rotate(-13 20 10.5)" />
        </svg>
        <span>Loosebrick</span>
      </a>
      <nav aria-label="Main">
        {PAGES.map(([id, name]) => <a key={id} href={'#/' + id} aria-current={page === id ? 'page' : undefined}>{name}</a>)}
      </nav>
      {children ? <div className="lb-right">{children}</div> : null}
    </header>
  );
}
