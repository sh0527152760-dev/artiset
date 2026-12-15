/* eslint-disable @next/next/no-img-element */
type Props = React.ImgHTMLAttributes<HTMLImageElement> & { src: string; priority?: boolean; fill?: boolean };
export default function Image({ src, priority: _p, fill: _f, ...rest }: Props) {
  void _p;
  void _f;
  return <img src={src.replace(/^\//, "")} {...rest} alt={rest.alt ?? ""} />;
}
