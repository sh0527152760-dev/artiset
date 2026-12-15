import { forwardRef } from "react";
import { navigate } from "./router";

type Props = React.AnchorHTMLAttributes<HTMLAnchorElement> & { href: string; prefetch?: boolean; scroll?: boolean; replace?: boolean };

const Link = forwardRef<HTMLAnchorElement, Props>(function Link({ href, onClick, prefetch: _p, scroll: _s, replace, target, ...rest }, ref) {
  void _p;
  void _s;
  const external = /^(https?:|mailto:|tel:)/.test(href);
  return (
    <a
      ref={ref}
      href={external ? href : "#"}
      target={external ? target : undefined}
      {...rest}
      onClick={(e) => {
        onClick?.(e);
        if (external || e.defaultPrevented) return;
        e.preventDefault();
        navigate(href, replace);
      }}
    />
  );
});
export default Link;
