import { createElement } from "react";

/** Test stand-in so the news board can render without the auth client. */
export function MediaImage(props: { src: string | null; alt: string; className?: string }) {
  if (!props.src) return null;
  return createElement("img", { src: props.src, alt: props.alt, className: props.className });
}
