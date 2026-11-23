const NODE_TYPE_BITS: Record<number, number> = { 1: 0x1, 3: 0x4, 8: 0x80, 9: 0x100, 11: 0x400 };

type AnyNode = any;

function nextInScope(node: AnyNode, scope: AnyNode): AnyNode {
  if (node.firstChild) return node.firstChild;
  let current = node;
  while (current && current !== scope) {
    if (current.nextSibling) return current.nextSibling;
    current = current.parentNode;
  }
  return null;
}

// linkedom ignores assignments to currentNode, but Lit reuses one walker by
// re-pointing it at each template fragment. This walker supports that.
export function createTreeWalker(root: AnyNode, whatToShow = 0xffffffff): TreeWalkerShape {
  let scope = root;
  let current = root;

  const accepts = (node: AnyNode): boolean => {
    const bit = NODE_TYPE_BITS[node.nodeType];
    return bit !== undefined && (whatToShow & bit) !== 0;
  };

  return {
    get currentNode() {
      return current;
    },
    set currentNode(node: AnyNode) {
      scope = node;
      current = node;
    },
    nextNode(): AnyNode {
      let node = nextInScope(current, scope);
      while (node) {
        current = node;
        if (accepts(node)) return node;
        node = nextInScope(node, scope);
      }
      return null;
    },
  };
}

type TreeWalkerShape = {
  currentNode: AnyNode;
  nextNode(): AnyNode;
};
