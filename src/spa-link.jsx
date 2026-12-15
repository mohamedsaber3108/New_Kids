// A real link that keeps SPA routing: modifier keys, middle click and new-tab clicks fall through to the browser.
export function SpaLink({href, nav, children, ...rest}) {
  const onClick = e => {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    nav(href);
  };
  return <a href={href} onClick={onClick} {...rest}>{children}</a>;
}
