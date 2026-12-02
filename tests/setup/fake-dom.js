export function createElement(options = {}) {
  const {
    tag = 'div',
    type = '',
    value = '',
    text = '',
    selectOptions = [],
    disabled = false,
    attributes = {},
    rect = { width: 120, height: 32, top: 0, left: 0 },
    interactive = true
  } = options;

  const element = {
    tagName: tag.toUpperCase(),
    type,
    value,
    textContent: text,
    options: selectOptions,
    disabled,
    interactive,
    events: [],
    clicked: false,
    scrolled: false,
    getAttribute: name => (name in attributes ? attributes[name] : null),
    hasAttribute: name => Object.prototype.hasOwnProperty.call(attributes, name),
    dispatchEvent: event => {
      element.events.push(event.type);
      return true;
    },
    click: () => {
      element.clicked = true;
    },
    scrollIntoView: () => {
      element.scrolled = true;
    },
    getBoundingClientRect: () => rect
  };

  return element;
}

export function createDocument(elements = {}, options = {}) {
  return {
    title: options.title || 'Practice page',
    location: { href: options.url || 'https://example.com/practice' },
    body: { innerText: options.bodyText || 'Practice page content' },
    querySelector: selector => elements[selector] || null,
    querySelectorAll: () => Object.values(elements).filter(element => element.interactive !== false)
  };
}

export function createPage(definitions, options = {}) {
  const nodes = {};
  const elements = definitions.map((definition, index) => {
    const node = createElement(definition);
    nodes[definition.selector] = node;
    return {
      id: index + 1,
      tag: definition.tag,
      type: definition.type || '',
      role: definition.role || '',
      elementType: definition.elementType || 'other',
      label: definition.label || definition.text || definition.selector,
      text: definition.text || '',
      placeholder: definition.placeholder || '',
      selector: definition.selector,
      options: definition.selectOptions || [],
      isSensitive: Boolean(definition.isSensitive)
    };
  });

  return {
    nodes,
    doc: createDocument(nodes, options),
    actionMap: {
      elements,
      pageTitle: options.title || 'Practice page',
      pageUrl: options.url || 'https://example.com/practice',
      timestamp: Date.now()
    }
  };
}
