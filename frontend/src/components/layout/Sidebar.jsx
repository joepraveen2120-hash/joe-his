import { useEffect, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { ChevronDown, ChevronRight, PanelLeft } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useMenuLook, useSmallWindow } from '../../utils/look';
import { useHospital } from '../module/hospital';
import { menuFor, partOf, pathOf } from './menu';

export default function Sidebar({ counts }) {
  const { hasPermission } = useAuth(), { name } = useHospital();
  const { pathname, search } = useLocation();
  const [{ slim: wish, folded }, change] = useMenuLook();
  const small = useSmallWindow(), here = pathname + search, [wide, setWide] = useState(null);  // a small window shows the icons until the menu is opened on this page
  const slim = small ? wide !== here : wish;
  const list = useRef(null);
  const groups = menuFor(hasPermission);
  const fold = (title, shut) => change({ folded: { ...folded, [title]: shut } });

  // The page that is open is always to be seen in the menu
  const home = groups.find(g => g.items.some(i => i.path === pathname || i.sub?.some(p => p.path === pathname)))?.title;
  useEffect(() => { if (home && folded[home]) fold(home, false); }, [pathname]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { list.current.querySelector('.on')?.scrollIntoView({ block: 'nearest' }); }, [pathname, search, slim]);

  return (
    <nav className={slim ? 'nav slim' : 'nav'} aria-label="Main menu">
      <div className="nav-top">
        <Link to="/" className="nav-logo" aria-label={`${name}, home`} title={slim ? name : undefined}><Logo />{!slim && <span><strong title={name}>{name}</strong><span>Hospital Suite</span></span>}</Link>
        <button type="button" className="nav-fold" aria-label={slim ? 'Wide menu' : 'Narrow menu'} title={slim ? 'Wide menu' : 'Narrow menu'} onClick={() => (small ? setWide(slim ? here : null) : change({ slim: !wish }))}><PanelLeft size={18} /></button>
      </div>
      <div ref={list} className="nav-list">
        {groups.map(({ title, items }) => {
          const open = slim || !folded[title];
          return (
            <div key={title} className="nav-group">
              {title && !slim && (
                <button type="button" className="nav-item nav-head" aria-expanded={open} onClick={() => fold(title, open)}><span>{title}</span>{open ? <ChevronDown size={14} strokeWidth={2.2} /> : <ChevronRight size={14} strokeWidth={2.2} />}</button>
              )}
              {open && (slim ? items.flatMap(i => [i, ...(i.sub ?? []).filter(p => p.path)]) : items).map(item => {
                const { path, label, icon: Icon, count, sub } = item, n = counts[count] || 0;
                const parts = !slim && sub && !folded[path], part = !slim && sub ? partOf(item, pathname, search) : undefined, here = pathname === path || !!part, on = here && !(parts && part);
                const link = (
                  <Link key={path} to={path} className={on ? 'nav-item on' : here ? 'nav-item in' : 'nav-item'} title={slim ? label : undefined} aria-label={n ? `${label}, ${n}` : label} aria-current={on ? 'page' : undefined}>
                    <Icon size={18} />
                    {!slim && <span>{label}</span>}
                    {n > 0 && (slim ? <span className="nav-dot" /> : <span className="nav-count">{n > 999 ? '999+' : n}</span>)}
                  </Link>
                );
                if (slim || !sub) return link;
                return (
                  <div key={path} className="nav-page">
                    {link}
                    <button type="button" className="nav-more" aria-expanded={!!parts} aria-label={`${parts ? 'Hide' : 'Show'} the parts of ${label}`} onClick={() => fold(path, !!parts)}>{parts ? <ChevronDown size={16} /> : <ChevronRight size={16} />}</button>
                    {parts && (
                      <div className="nav-sub">
                        {sub.map(p => <Link key={p.label} to={pathOf(item, p)} className={p === part ? 'nav-part on' : 'nav-part'} aria-current={p === part ? 'page' : undefined}>{p.label}</Link>)}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          );
        })}
      </div>
    </nav>
  );
}

export const Logo = ({ size = 34 }) => (
  <svg aria-hidden="true" width={size} height={size} viewBox="0 0 34 34"><rect width="34" height="34" rx="10" fill="#2b6bea" /><path d="M14 7h6v6.5h6.5v6H20V21a6 6 0 0 1-6 6h-3v-5.2h1.5a1.5 1.5 0 0 0 1.5-1.5v-.8H7.5v-6H14z" fill="#fff" /></svg>
);
