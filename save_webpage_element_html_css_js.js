(async () => {
  const root = $0;

  if (!root) {
    console.error("❌ Select the section in the Elements panel first.");
    return;
  }

  console.clear();
  console.log("🚀 Extracting:", root);

  // ============================================================
  // Utilities
  // ============================================================

  const unique = arr => [...new Set(arr.filter(Boolean))];

  const absoluteURL = value => {
    try {
      return new URL(value, location.href).href;
    } catch {
      return value;
    }
  };

  const download = (filename, content, type = "text/plain") => {
    const blob = new Blob([content], { type });
    const url = URL.createObjectURL(blob);

    const a = document.createElement("a");
    a.href = url;
    a.download = filename;

    document.body.appendChild(a);
    a.click();
    a.remove();

    setTimeout(() => URL.revokeObjectURL(url), 3000);
  };

  const elements = [
    root,
    ...root.querySelectorAll("*")
  ];

  // ============================================================
  // HTML
  // ============================================================

  const html = root.outerHTML;

  // ============================================================
  // CSS
  // ============================================================

  let css = "";

  const matchesSection = selector => {
    if (!selector) return false;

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
  };

  const processCSSRules = rules => {

    for (const rule of rules) {

      // ------------------------------------------
      // Normal selector
      // ------------------------------------------

      if (rule.type === CSSRule.STYLE_RULE) {

        if (matchesSection(rule.selectorText)) {
          css += rule.cssText + "\n\n";
        }
      }

      // ------------------------------------------
      // @media
      // ------------------------------------------

      else if (rule.type === CSSRule.MEDIA_RULE) {

        let nested = "";

        for (const child of rule.cssRules) {

          if (
            child.type === CSSRule.STYLE_RULE &&
            matchesSection(child.selectorText)
          ) {
            nested +=
              "  " +
              child.cssText +
              "\n";
          }
        }

        if (nested) {
          css +=
            `@media ${rule.conditionText} {\n` +
            nested +
            "}\n\n";
        }
      }

      // ------------------------------------------
      // @supports
      // ------------------------------------------

      else if (rule.type === CSSRule.SUPPORTS_RULE) {

        let nested = "";

        for (const child of rule.cssRules) {

          if (
            child.type === CSSRule.STYLE_RULE &&
            matchesSection(child.selectorText)
          ) {
            nested +=
              "  " +
              child.cssText +
              "\n";
          }
        }

        if (nested) {
          css +=
            `@supports ${rule.conditionText} {\n` +
            nested +
            "}\n\n";
        }
      }

      // ------------------------------------------
      // @font-face
      // ------------------------------------------

      else if (
        rule.type === CSSRule.FONT_FACE_RULE
      ) {
        css += rule.cssText + "\n\n";
      }

      // ------------------------------------------
      // @keyframes
      // ------------------------------------------

      else if (
        rule.type === CSSRule.KEYFRAMES_RULE
      ) {
        css += rule.cssText + "\n\n";
      }

      // ------------------------------------------
      // Other nested rules
      // ------------------------------------------

      else if (rule.cssRules) {

        try {
          processCSSRules(rule.cssRules);
        } catch { }
      }
    }
  };

  const externalCSS = [];

  for (const sheet of document.styleSheets) {

    if (sheet.href) {
      externalCSS.push(sheet.href);
    }

    try {

      if (sheet.cssRules) {
        processCSSRules(sheet.cssRules);
      }

    } catch (error) {

      console.warn(
        "⚠️ Cannot access stylesheet:",
        sheet.href
      );
    }
  }

  // ============================================================
  // Inline styles
  // ============================================================

  elements.forEach((el, index) => {

    const style = el.getAttribute("style");

    if (!style) return;

    css += `
/* Inline style: element ${index} */
[data-extracted-element="${index}"] {
  ${style}
}

`;
  });

  // ============================================================
  // CSS variables inherited from ancestors
  // ============================================================

  const cssVariables = new Map();

  let current = root;

  while (current && current.nodeType === 1) {

    for (const property of current.style) {

      if (property.startsWith("--")) {

        cssVariables.set(
          property,
          current.style.getPropertyValue(property)
        );
      }
    }

    current = current.parentElement;
  }

  if (cssVariables.size) {

    css += `
/* CSS variables inherited from ancestors */

:root {
${[...cssVariables]
        .map(([key, value]) => `  ${key}: ${value};`)
        .join("\n")}
}

`;
  }

  // ============================================================
  // JavaScript
  // ============================================================

  let javascript = "";

  // ------------------------------------------------------------
  // Inline <script>
  // ------------------------------------------------------------

  root.querySelectorAll("script").forEach((script, index) => {

    if (script.src) {

      javascript +=
        `// External script ${index}\n` +
        `// ${script.src}\n\n`;

    } else {

      javascript +=
        `// Inline script ${index}\n\n` +
        script.textContent +
        "\n\n";
    }
  });

  // ------------------------------------------------------------
  // Inline event attributes
  // ------------------------------------------------------------

  elements.forEach((el, index) => {

    for (const attr of el.attributes) {

      if (
        attr.name.toLowerCase().startsWith("on")
      ) {

        javascript +=
          `// ${attr.name} on element ${index}\n` +
          `${attr.value}\n\n`;
      }
    }
  });

  // ============================================================
  // DevTools event listeners
  // ============================================================

  const eventListeners = [];

  if (typeof getEventListeners === "function") {

    for (const el of elements) {

      try {

        const listeners =
          getEventListeners(el);

        for (const [type, handlers] of Object.entries(listeners)) {

          for (const handler of handlers) {

            eventListeners.push({
              element: el,
              type,
              handler
            });

            javascript +=
              `// addEventListener("${type}")\n`;

            if (handler.listener) {

              try {
                javascript +=
                  handler.listener.toString() +
                  "\n\n";
              } catch {
                javascript +=
                  "// Listener source unavailable\n\n";
              }

            } else {

              javascript +=
                "// Listener source unavailable\n\n";
            }
          }
        }

      } catch { }
    }

  } else {

    console.warn(
      "⚠️ getEventListeners() is unavailable."
    );
  }

  // ============================================================
  // External JavaScript
  // ============================================================

  const externalJS = unique(
    [
      ...document.querySelectorAll("script[src]")
    ].map(script => absoluteURL(script.src))
  );

  // ============================================================
  // Images
  // ============================================================

  const images = [];

  root.querySelectorAll("img").forEach(img => {

    if (img.src) {
      images.push(absoluteURL(img.src));
    }

    if (img.currentSrc) {
      images.push(absoluteURL(img.currentSrc));
    }

    if (img.srcset) {

      img.srcset
        .split(",")
        .forEach(item => {

          const url =
            item.trim().split(/\s+/)[0];

          if (url) {
            images.push(
              absoluteURL(url)
            );
          }
        });
    }
  });

  // picture/source
  root.querySelectorAll("source").forEach(source => {

    if (source.src) {
      images.push(
        absoluteURL(source.src)
      );
    }

    if (source.srcset) {

      source.srcset
        .split(",")
        .forEach(item => {

          const url =
            item.trim().split(/\s+/)[0];

          if (url) {
            images.push(
              absoluteURL(url)
            );
          }
        });
    }
  });

  // ============================================================
  // Background images
  // ============================================================

  const backgroundImages = [];

  elements.forEach(el => {

    try {

      const style =
        getComputedStyle(el);

      const backgrounds = [
        style.backgroundImage,
        style.maskImage,
        style.webkitMaskImage
      ];

      for (const background of backgrounds) {

        if (
          !background ||
          background === "none"
        ) {
          continue;
        }

        const matches =
          background.match(
            /url\(["']?(.*?)["']?\)/g
          );

        if (!matches) continue;

        matches.forEach(match => {

          const url = match
            .replace(/^url\(["']?/, "")
            .replace(/["']?\)$/, "");

          backgroundImages.push(
            absoluteURL(url)
          );
        });
      }

    } catch { }
  });

  // ============================================================
  // Fonts
  // ============================================================

  const fonts = new Set();

  elements.forEach(el => {

    try {

      const style =
        getComputedStyle(el);

      if (style.fontFamily) {
        fonts.add(style.fontFamily);
      }

    } catch { }
  });

  // Find font files in CSS
  const fontFiles = [];

  for (const sheet of document.styleSheets) {

    try {

      const rules = sheet.cssRules;

      if (!rules) continue;

      const scanFonts = rules => {

        for (const rule of rules) {

          if (
            rule.type === CSSRule.FONT_FACE_RULE
          ) {

            const src =
              rule.style.getPropertyValue("src");

            if (src) {

              const matches =
                src.match(
                  /url\(["']?(.*?)["']?\)/g
                );

              if (matches) {

                matches.forEach(match => {

                  const url = match
                    .replace(/^url\(["']?/, "")
                    .replace(/["']?\)$/, "");

                  fontFiles.push(
                    absoluteURL(url)
                  );
                });
              }
            }
          }

          if (rule.cssRules) {
            try {
              scanFonts(rule.cssRules);
            } catch { }
          }
        }
      };

      scanFonts(rules);

    } catch { }
  }

  // ============================================================
  // Other assets
  // ============================================================

  const videos = unique(
    [...root.querySelectorAll("video")]
      .map(video =>
        video.currentSrc ||
        video.src
      )
      .filter(Boolean)
      .map(absoluteURL)
  );

  const audio = unique(
    [...root.querySelectorAll("audio")]
      .map(audio => audio.currentSrc || audio.src)
      .filter(Boolean)
      .map(absoluteURL)
  );

  // ============================================================
  // Deduplicate
  // ============================================================

  const imageAssets =
    unique(images);

  const backgroundAssets =
    unique(backgroundImages);

  const allFonts =
    unique(fontFiles);

  // ============================================================
  // Event listener metadata
  // ============================================================

  const listenerMetadata =
    eventListeners.map(item => {

      const index =
        elements.indexOf(item.element);

      return {
        elementIndex: index,
        tag: item.element.tagName?.toLowerCase(),
        id: item.element.id || null,
        className:
          typeof item.element.className === "string"
            ? item.element.className
            : null,
        event: item.type,
        useCapture:
          item.handler?.useCapture ?? false,
        passive:
          item.handler?.passive ?? false,
        once:
          item.handler?.once ?? false
      };
    });

  // ============================================================
  // Manifest
  // ============================================================

  const manifest = {

    sourcePage: location.href,

    extractedAt:
      new Date().toISOString(),

    selectedElement: {
      tag: root.tagName?.toLowerCase(),
      id: root.id || null,
      className:
        typeof root.className === "string"
          ? root.className
          : null
    },

    files: {
      html: "index.html",
      css: "style.css",
      javascript: "script.js"
    },

    externalDependencies: {
      css: unique(externalCSS),
      javascript: externalJS
    },

    assets: {
      images: imageAssets,
      backgroundImages: backgroundAssets,
      fonts: allFonts,
      videos,
      audio
    },

    fonts: [...fonts],

    eventListeners: listenerMetadata
  };

  // ============================================================
  // Standalone HTML
  // ============================================================

  const standaloneHTML = `<!DOCTYPE html>
<html lang="en">

<head>

<meta charset="UTF-8">

<meta
  name="viewport"
  content="width=device-width, initial-scale=1.0"
>

<title>Extracted Section</title>

<link
  rel="stylesheet"
  href="style.css"
>

</head>

<body>

${html}

<script src="script.js"></script>

</body>

</html>
`;

  // ============================================================
  // Asset list
  // ============================================================

  const assetsText = [
    "SOURCE PAGE",
    "===========",
    location.href,
    "",
    "IMAGES",
    "=======",
    ...imageAssets,
    "",
    "BACKGROUND IMAGES",
    "=================",
    ...backgroundAssets,
    "",
    "FONT FILES",
    "==========",
    ...allFonts,
    "",
    "VIDEOS",
    "=======",
    ...videos,
    "",
    "AUDIO",
    "=====",
    ...audio,
    "",
    "EXTERNAL CSS",
    "============",
    ...unique(externalCSS),
    "",
    "EXTERNAL JAVASCRIPT",
    "====================",
    ...externalJS
  ].join("\n");

  // ============================================================
  // Download
  // ============================================================

  download(
    "index.html",
    standaloneHTML,
    "text/html"
  );

  await new Promise(r => setTimeout(r, 300));

  download(
    "style.css",
    css,
    "text/css"
  );

  await new Promise(r => setTimeout(r, 300));

  download(
    "script.js",
    javascript,
    "text/javascript"
  );

  await new Promise(r => setTimeout(r, 300));

  download(
    "manifest.json",
    JSON.stringify(manifest, null, 2),
    "application/json"
  );

  await new Promise(r => setTimeout(r, 300));

  download(
    "assets.txt",
    assetsText,
    "text/plain"
  );

  // ============================================================
  // Console summary
  // ============================================================

  console.log(
    "%c✅ EXTRACTION COMPLETE",
    "font-size:20px;font-weight:bold"
  );

  console.table({
    "HTML": "index.html",
    "CSS": `${css.length} characters`,
    "JavaScript": `${javascript.length} characters`,
    "Images": imageAssets.length,
    "Background images": backgroundAssets.length,
    "Fonts": allFonts.length,
    "External CSS": unique(externalCSS).length,
    "External JS": externalJS.length,
    "Event listeners": listenerMetadata.length
  });

  console.log("📄 HTML:", html);
  console.log("🎨 CSS:", css);
  console.log("⚙️ JavaScript:", javascript);
  console.log("🖼️ Images:", imageAssets);
  console.log("🔤 Fonts:", allFonts);
  console.log("📦 External JS:", externalJS);
  console.log("🎧 Event listeners:", listenerMetadata);

})();
