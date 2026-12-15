import NextLink from "next/link";
import type { ComponentProps } from "react";

/**
 * next/link without preloading. On prashantsinha.dev this app sits behind the main site, and both
 * Vercel projects rewrite preload requests, so every one of them ends in a 404. Clicks work normally.
 */
export default function Link(props: ComponentProps<typeof NextLink>) {
  return <NextLink {...props} prefetch={false} />;
}
