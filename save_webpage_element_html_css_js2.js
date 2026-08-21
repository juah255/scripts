(async () => {
  const root = $0;

  if (!root) {
    console.error("Select an element in the Elements panel first.");
    return;
  }

  console.log("Extracting:", root);

  // --------------------------------------------------
  // Get all elements in the selected section
  // --------------------------------------------------

  const elements = [
    root,
    ...root.querySelectorAll("*")
  ];

  // --------------------------------------------------
  // Extract HTML
  // --------------------------------------------------

  const html = root.outerHTML;

  // --------------------------------------------------
  // Extract CSS
  // --------------------------------------------------

  let css = "";

  function elementMatches(selector) {
    try {
      return elements.some(el => {
        try {
          return el.matches(selector);
        } catch {
          return false;
        }
      });
    } catch {
      return false;
    }
  }

  function processRules(rules) {
    for (const rule of rules) {

      // Normal CSS rule
      if (rule.type === CSSRule.STYLE_RULE) {

        if (elementMatches(rule.selectorText)) {
          css += rule.cssText + "\n\n";
        }
      }

      // @media
      else if (rule.type === CSSRule.MEDIA_RULE) {

        let nested = "";

        for (const child of rule.cssRules) {

          if (
            child.type === CSSRule.STYLE_RULE &&
            elementMatches(child.selectorText)
          ) {
            nested += "  " + child.cssText + "\n";
          }
        }

        if (nested) {
          css +=
            `@media ${rule.conditionText} {\n` +
            nested +
            "}\n\n";
        }
      }

      // @supports
      else if (rule.type === CSSRule.SUPPORTS_RULE) {

        let nested = "";

        for (const child of rule.cssRules) {

          if (
            child.type === CSSRule.STYLE_RULE &&
            elementMatches(child.selectorText)
          ) {
            nested += "  " + child.cssText + "\n";
          }
        }

        if (nested) {
          css +=
            `@supports ${rule.conditionText} {\n` +
            nested +
            "}\n\n";
        }
      }

      // Animations
      else if (rule.type === CSSRule.KEYFRAMES_RULE) {
        css += rule.cssText + "\n\n";
      }

      // Fonts
      else if (rule.type === CSSRule.FONT_FACE_RULE) {
        css += rule.cssText + "\n\n";
      }
    }
  }

  // Read stylesheets
  for (const sheet of document.styleSheets) {

    try {
      if (sheet.cssRules) {
        processRules(sheet.cssRules);
      }
    } catch (e) {
      console.warn(
        "Could not access stylesheet:",
        sheet.href
      );
    }
  }

  // --------------------------------------------------
  // Inline styles
  // --------------------------------------------------

  elements.forEach((el, index) => {

    if (!el.getAttribute("style")) return;

    css += `
/* Inline style ${index} */
[data-extracted-element="${index}"] {
  ${el.getAttribute("style")}
}

`;
  });

  // --------------------------------------------------
  // Extract JavaScript
  // --------------------------------------------------

  let js = "";

  // Inline <script>
  root.querySelectorAll("script").forEach((script, i) => {

    if (script.src) {

      js +=
        `// External script\n` +
        `// ${script.src}\n\n`;

    } else {

      js +=
        `// Inline script ${i}\n` +
        script.textContent +
        "\n\n";
    }
  });

  // Inline event handlers
  elements.forEach((el, index) => {

    for (const attr of el.attributes) {

      if (attr.name.startsWith("on")) {

        js +=
          `// ${attr.name} on element ${index}\n` +
          attr.value +
          "\n\n";
      }
    }
  });

  // --------------------------------------------------
  // External CSS
  // --------------------------------------------------

  const externalCSS = [
    ...document.querySelectorAll(
      'link[rel="stylesheet"]'
    )
  ]
    .map(link => link.href)
    .filter(Boolean);

  // --------------------------------------------------
  // External JS
  // --------------------------------------------------

  const externalJS = [
    ...document.querySelectorAll(
      "script[src]"
    )
  ]
    .map(script => script.src)
    .filter(Boolean);

  // --------------------------------------------------
  // Assets
  // --------------------------------------------------

  const images = [
    ...root.querySelectorAll("img")
  ]
    .map(img => img.src)
    .filter(Boolean);

  // Background images
  const backgrounds = [];

  elements.forEach(el => {

    const style = getComputedStyle(el);

    const bg = style.backgroundImage;

    if (
      bg &&
      bg !== "none"
    ) {

      const matches =
        bg.match(/url\(["']?(.*?)["']?\)/g);

      if (matches) {

        matches.forEach(match => {

          const url = match
            .replace(/^url\(["']?/, "")
            .replace(/["']?\)$/, "");

          backgrounds.push(
            new URL(url, location.href).href
          );
        });
      }
    }
  });

  // --------------------------------------------------
  // Download helper
  // --------------------------------------------------

  function download(
    filename,
    content,
    type
  ) {

    const blob = new Blob(
      [content],
      { type }
    );

    const url =
      URL.createObjectURL(blob);

    const a =
      document.createElement("a");

    a.href = url;
    a.download = filename;

    document.body.appendChild(a);

    a.click();

    a.remove();

    setTimeout(
      () => URL.revokeObjectURL(url),
      5000
    );
  }

  // --------------------------------------------------
  // Create standalone HTML
  // --------------------------------------------------

  const standaloneHTML = `
<!DOCTYPE html>

<html>

<head>

<meta charset="UTF-8">

<meta
  name="viewport"
  content="width=device-width, initial-scale=1.0"
>

<title>Extracted Section</title>

<style>

${css}

</style>

</head>

<body>

${html}

<script>

${js}

</script>

</body>

</html>
`;

  // --------------------------------------------------
  // Download
  // --------------------------------------------------

  download(
    "index.html",
    standaloneHTML,
    "text/html"
  );

  await new Promise(
    resolve => setTimeout(resolve, 300)
  );

  download(
    "style.css",
    css,
    "text/css"
  );

  await new Promise(
    resolve => setTimeout(resolve, 300)
  );

  download(
    "script.js",
    js,
    "text/javascript"
  );

  await new Promise(
    resolve => setTimeout(resolve, 300)
  );

  download(
    "assets.txt",
    [
      "IMAGES",
      "=======",
      ...images,
      "",
      "BACKGROUND IMAGES",
      "=================",
      ...backgrounds,
      "",
      "EXTERNAL CSS",
      "============",
      ...externalCSS,
      "",
      "EXTERNAL JAVASCRIPT",
      "====================",
      ...externalJS
    ].join("\n"),
    "text/plain"
  );

  console.log(
    "%cExtraction complete!",
    "font-size:18px;font-weight:bold"
  );

})();
