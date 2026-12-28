export const FIND_PICTURE_CAPTCHA = `() => {
  const pictureWords = /(?<!(?<![a-z])(?:re|h)-?)captcha|图形验证码|圖形驗證碼|图片验证码|圖片驗證碼/i;
  const fieldWords = /(characters|letters|text|code|digits|numbers) (you see |shown |displayed )?(in|from|on) the (image|picture)/i;
  const describe = (element, names) => names.map((name) => element.getAttribute(name) || "").join(" ");
  const shown = (element) => element.checkVisibility({ visibilityProperty: true, opacityProperty: true });
  const gap = (left, right) => {
    const a = left.getBoundingClientRect();
    const b = right.getBoundingClientRect();
    return Math.max(a.left - b.right, b.left - a.right, a.top - b.bottom, b.top - a.bottom, 0);
  };
  const near = (picture, field) => gap(picture, field) <= 100;
  const pictures = [...document.querySelectorAll("img, canvas, svg, input[type='image']")].filter((element) => {
    const rect = element.getBoundingClientRect();
    return rect.width >= 40 && rect.width <= 500 && rect.height >= 20 && rect.height <= 200 && shown(element);
  });
  if (pictures.length === 0) return null;
  const fields = [...document.querySelectorAll("input")].filter((element) => {
    const rect = element.getBoundingClientRect();
    return ["text", "tel", "number"].includes(element.type) && !element.disabled && !element.readOnly &&
      rect.width > 20 && rect.height > 10 && shown(element);
  });
  const isMarked = (picture) =>
    pictureWords.test(describe(picture, ["id", "class", "name", "alt", "title", "src"]).slice(0, 2000));
  const fieldBeside = (picture) => {
    const candidates = fields.filter((field) => near(picture, field));
    if (candidates.length === 0) return undefined;
    let container = picture.parentElement;
    while (container && !candidates.some((field) => container.contains(field))) container = container.parentElement;
    const inside = candidates.filter((field) => container && container.contains(field));
    const after = (field) => picture.compareDocumentPosition(field) & Node.DOCUMENT_POSITION_FOLLOWING;
    return inside.find(after) || inside[inside.length - 1];
  };
  for (const field of fields) {
    const words = describe(field, ["id", "name", "placeholder", "aria-label", "title"]) + " " +
      [...(field.labels || [])].map((label) => label.textContent || "").join(" ");
    if (!pictureWords.test(words) && !fieldWords.test(words)) continue;
    const beside = pictures.filter((picture) => near(picture, field)).sort((left, right) => gap(left, field) - gap(right, field));
    const picture = beside.find(isMarked) || beside[0];
    if (picture) return { picture, field };
  }
  const marked = pictures.find(isMarked);
  const field = marked && fieldBeside(marked);
  return field ? { picture: marked, field } : null;
}`;
