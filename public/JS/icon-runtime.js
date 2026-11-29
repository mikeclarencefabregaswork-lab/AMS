/**
 * Shared offline SVG icon renderer used by the login and application shells.
 * Icon node definitions remain with each entry point.
 */
(function exposeIconRuntime(global) {
  const svgAttributes = {
    xmlns: `http://www.w3.org/2000/svg`,
    width: 24,
    height: 24,
    viewBox: `0 0 24 24`,
    fill: `none`,
    stroke: `currentColor`,
    "stroke-width": 2,
    "stroke-linecap": `round`,
    "stroke-linejoin": `round`,
  };

  function createSvgElement([tagName, attributes, children]) {
    const element = document.createElementNS(
      `http://www.w3.org/2000/svg`,
      tagName,
    );
    Object.entries(attributes).forEach(([name, value]) =>
      element.setAttribute(name, String(value)),
    );
    children?.forEach((child) => element.appendChild(createSvgElement(child)));
    return element;
  }

  function iconKey(name) {
    const camelCase = name.replace(
      /^([A-Z])|[\s-_]+(\w)/g,
      (_match, firstLetter, followingLetter) =>
        followingLetter
          ? followingLetter.toUpperCase()
          : firstLetter.toLowerCase(),
    );
    return camelCase.charAt(0).toUpperCase() + camelCase.slice(1);
  }

  function classNames(...values) {
    return values
      .filter(
        (value, index, allValues) =>
          value && value.trim() && allValues.indexOf(value) === index,
      )
      .join(` `)
      .trim();
  }

  function classList(attributes) {
    if (typeof attributes === `string`) return attributes;
    if (!attributes?.class) return [];
    return Array.isArray(attributes.class)
      ? attributes.class
      : String(attributes.class).split(` `);
  }

  function hasAccessibleName(attributes) {
    return Object.keys(attributes).some(
      (name) => name.startsWith(`aria-`) || name === `role` || name === `title`,
    );
  }

  function replaceIcon(placeholder, { nameAttribute, icons, attributes }) {
    const name = placeholder.getAttribute(nameAttribute);
    if (name == null) return;
    const nodes = icons[iconKey(name)];
    if (!nodes) {
      console.warn(
        `${placeholder.outerHTML} icon name was not found in the provided icons object.`,
      );
      return;
    }

    const placeholderAttributes = Object.fromEntries(
      Array.from(placeholder.attributes).map((attribute) => [
        attribute.name,
        attribute.value,
      ]),
    );
    const accessibility = hasAccessibleName(placeholderAttributes)
      ? {}
      : { "aria-hidden": `true` };
    const combinedAttributes = {
      ...svgAttributes,
      "data-lucide": name,
      ...accessibility,
      ...attributes,
      ...placeholderAttributes,
    };
    const classes = classNames(
      `lucide`,
      `lucide-${name}`,
      ...classList(placeholderAttributes),
      ...classList(attributes),
    );
    if (classes) combinedAttributes.class = classes;

    const icon = createSvgElement([`svg`, combinedAttributes, nodes]);
    placeholder.parentNode?.replaceChild(icon, placeholder);
  }

  function createIcons({
    icons = {},
    nameAttr = `data-lucide`,
    attrs = {},
    root = document,
    inTemplates = false,
  } = {}) {
    if (!Object.keys(icons).length)
      throw Error(`Please provide an icons object.`);
    if (!root)
      throw Error(`Icon rendering requires a browser document or element.`);

    root.querySelectorAll(`[${nameAttr}]`).forEach((placeholder) =>
      replaceIcon(placeholder, {
        nameAttribute: nameAttr,
        icons,
        attributes: attrs,
      }),
    );

    if (inTemplates)
      root.querySelectorAll(`template`).forEach((template) =>
        createIcons({
          icons,
          nameAttr,
          attrs,
          root: template.content,
          inTemplates,
        }),
      );

    if (nameAttr === `data-lucide`)
      root.querySelectorAll(`[icon-name]`).forEach((placeholder) =>
        replaceIcon(placeholder, {
          nameAttribute: `icon-name`,
          icons,
          attributes: attrs,
        }),
      );
  }

  global.AMSIconRuntime = Object.freeze({ createIcons });
})(window);
