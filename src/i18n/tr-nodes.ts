import { Fragment, createElement, type ReactNode } from 'react'

/**
 * A translated sentence with elements inside it (a link, a bold word): its {0}, {1}… become the
 * given nodes, so each language places them where its grammar wants. Call it on tr()'s result
 * without args: withNodes(tr('{0} et {1} répondent aux plus fréquentes.'), [<Link …/>, <Link …/>]).
 */
export function withNodes(text: string, nodes: readonly ReactNode[]): ReactNode[] {
  return text.split(/(\{\d\})/).filter(Boolean).map((part, i) => {
    const m = /^\{(\d)\}$/.exec(part)
    return createElement(Fragment, { key: i }, m ? nodes[+m[1]] : part)
  })
}
