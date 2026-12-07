/* ============================================================
   Password Saver — offline PDF export.
   Each A4 page is rendered to a canvas (Unicode/Hindi friendly),
   then the JPEG pages are wrapped into a compact PDF file.
   No libraries. No network.
   ============================================================ */

'use strict';

(function () {
  const PAGE_WIDTH = 1240;
  const PAGE_HEIGHT = 1754;
  const MARGIN_X = 96;
  const MARGIN_TOP = 108;
  const CONTENT_WIDTH = PAGE_WIDTH - MARGIN_X * 2;
  const CONTENT_BOTTOM = PAGE_HEIGHT - 132;
  const FOOTER_Y = PAGE_HEIGHT - 74;

  const FONT_STACK = '"Segoe UI", "Nirmala UI", "Noto Sans", system-ui, -apple-system, sans-serif';

  const FONTS = {
    title: '800 42px ' + FONT_STACK,
    subtitle: '400 20px ' + FONT_STACK,
    small: '400 15px ' + FONT_STACK,
    company: '800 29px ' + FONT_STACK,
    label: '700 16px ' + FONT_STACK,
    value: '400 20px ' + FONT_STACK,
    mono: '600 20px Consolas, "Courier New", monospace',
    note: '400 19px ' + FONT_STACK,
    footer: '400 14px ' + FONT_STACK,
    pageHeader: '800 24px ' + FONT_STACK,
  };

  const COLORS = {
    ink: '#2c3150',
    muted: '#6d7599',
    accent: '#5a6488',
    line: 'rgba(109, 117, 153, 0.28)',
  };

  /* ---------------- text helpers ---------------- */

  function wrapText(ctx, text, maxWidth) {
    const result = [];
    const paragraphs = String(text == null ? '' : text).split('\n');

    for (const paragraph of paragraphs) {
      if (paragraph === '') {
        result.push('');
        continue;
      }

      let line = '';
      for (const word of paragraph.split(' ')) {
        const candidate = line ? line + ' ' + word : word;
        if (ctx.measureText(candidate).width <= maxWidth) {
          line = candidate;
          continue;
        }

        if (line) result.push(line);

        if (ctx.measureText(word).width <= maxWidth) {
          line = word;
          continue;
        }

        // Very long word (e.g. a generated password): break by character.
        let chunk = '';
        for (const character of word) {
          if (chunk && ctx.measureText(chunk + character).width > maxWidth) {
            result.push(chunk);
            chunk = character;
          } else {
            chunk += character;
          }
        }
        line = chunk;
      }
      result.push(line);
    }

    return result.length ? result : [''];
  }

  function labeledLayout(ctx, label, value, valueFont, lineHeight) {
    ctx.font = FONTS.label;
    const indent = ctx.measureText(label).width + 14;
    ctx.font = valueFont;
    const lines = wrapText(ctx, value === '' ? '—' : value, CONTENT_WIDTH - indent);
    return {
      label,
      indent,
      lines,
      lineHeight,
      height: Math.max(24, lines.length * lineHeight),
    };
  }

  function drawLabeled(ctx, layout, x, y, valueFont, valueColor) {
    ctx.font = FONTS.label;
    ctx.fillStyle = COLORS.muted;
    ctx.fillText(layout.label, x, y + 1);

    ctx.font = valueFont;
    ctx.fillStyle = valueColor;
    layout.lines.forEach((line, index) => {
      ctx.fillText(line, x + layout.indent, y + index * layout.lineHeight);
    });
  }

  function formatDate(date) {
    const day = date.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
    const time = date.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' });
    return day + ', ' + time;
  }

  /* ---------------- page chrome ---------------- */

  function makePage() {
    const canvas = document.createElement('canvas');
    canvas.width = PAGE_WIDTH;
    canvas.height = PAGE_HEIGHT;
    const ctx = canvas.getContext('2d');
    ctx.textBaseline = 'top';
    ctx.textAlign = 'left';
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, PAGE_WIDTH, PAGE_HEIGHT);
    return { canvas, ctx };
  }

  function drawCoverHeader(ctx, count, dateText) {
    let y = MARGIN_TOP;

    ctx.fillStyle = COLORS.accent;
    ctx.beginPath();
    ctx.roundRect(MARGIN_X, y, 10, 46, 5);
    ctx.fill();

    ctx.font = FONTS.title;
    ctx.fillStyle = COLORS.ink;
    ctx.fillText('Password Saver', MARGIN_X + 28, y - 2);
    y += 62;

    ctx.fillStyle = COLORS.accent;
    ctx.beginPath();
    ctx.roundRect(MARGIN_X, y, 96, 8, 4);
    ctx.fill();
    y += 32;

    ctx.font = FONTS.subtitle;
    ctx.fillStyle = COLORS.muted;
    ctx.fillText('Offline backup · ' + count + ' saved ' + (count === 1 ? 'entry' : 'entries'), MARGIN_X, y);
    y += 30;
    ctx.fillText('Exported on ' + dateText, MARGIN_X, y);
    y += 36;

    ctx.font = FONTS.small;
    ctx.fillStyle = COLORS.muted;
    ctx.fillText('This file contains plain-text passwords. Keep it somewhere safe.', MARGIN_X, y);
    y += 30;

    ctx.strokeStyle = COLORS.line;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(MARGIN_X, y);
    ctx.lineTo(MARGIN_X + CONTENT_WIDTH, y);
    ctx.stroke();

    return y + 34;
  }

  function drawPageHeader(ctx) {
    ctx.font = FONTS.pageHeader;
    ctx.fillStyle = COLORS.ink;
    ctx.fillText('Password Saver · Backup', MARGIN_X, MARGIN_TOP);

    const lineY = MARGIN_TOP + 42;
    ctx.strokeStyle = COLORS.line;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(MARGIN_X, lineY);
    ctx.lineTo(MARGIN_X + CONTENT_WIDTH, lineY);
    ctx.stroke();

    return lineY + 28;
  }

  function drawFooter(ctx, pageNumber) {
    ctx.strokeStyle = COLORS.line;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(MARGIN_X, FOOTER_Y - 22);
    ctx.lineTo(MARGIN_X + CONTENT_WIDTH, FOOTER_Y - 22);
    ctx.stroke();

    ctx.font = FONTS.footer;
    ctx.fillStyle = COLORS.muted;
    ctx.textAlign = 'left';
    ctx.fillText('Password Saver', MARGIN_X, FOOTER_Y);
    ctx.textAlign = 'right';
    ctx.fillText('Page ' + pageNumber, MARGIN_X + CONTENT_WIDTH, FOOTER_Y);
    ctx.textAlign = 'left';
  }

  /* ---------------- PDF assembly ---------------- */

  function assemblePdf(pages) {
    const encoder = new TextEncoder();
    const chunks = [];
    const offsets = [];
    let cursor = 0;

    const push = (data) => {
      const bytes = typeof data === 'string' ? encoder.encode(data) : data;
      chunks.push(bytes);
      cursor += bytes.length;
    };

    const addObject = (number, dictionary, stream) => {
      offsets[number] = cursor;
      push(number + ' 0 obj\n' + dictionary + '\n');
      if (stream) {
        push('stream\n');
        push(stream);
        push('\nendstream\n');
      }
      push('endobj\n');
    };

    const count = pages.length;
    const totalObjects = 2 + count * 3;

    push('%PDF-1.4\n');

    addObject(1, '<< /Type /Catalog /Pages 2 0 R >>');

    const kids = [];
    for (let i = 0; i < count; i += 1) kids.push(3 + i * 3 + ' 0 R');
    addObject(2, '<< /Type /Pages /Kids [' + kids.join(' ') + '] /Count ' + count + ' >>');

    for (let i = 0; i < count; i += 1) {
      const pageObject = 3 + i * 3;
      const contentObject = pageObject + 1;
      const imageObject = pageObject + 2;
      const jpeg = pages[i].bytes;
      const content = encoder.encode('q 595.28 0 0 841.89 0 0 cm /Im0 Do Q');

      addObject(
        pageObject,
        '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595.28 841.89] ' +
          '/Resources << /XObject << /Im0 ' + imageObject + ' 0 R >> >> ' +
          '/Contents ' + contentObject + ' 0 R >>'
      );

      addObject(contentObject, '<< /Length ' + content.length + ' >>', content);

      addObject(
        imageObject,
        '<< /Type /XObject /Subtype /Image /Width ' + PAGE_WIDTH + ' /Height ' + PAGE_HEIGHT +
          ' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ' + jpeg.length + ' >>',
        jpeg
      );
    }

    const xrefStart = cursor;
    push('xref\n0 ' + (totalObjects + 1) + '\n');
    push('0000000000 65535 f \n');
    for (let number = 1; number <= totalObjects; number += 1) {
      push(String(offsets[number] || 0).padStart(10, '0') + ' 00000 n \n');
    }
    push('trailer\n<< /Size ' + (totalObjects + 1) + ' /Root 1 0 R >>\n');
    push('startxref\n' + xrefStart + '\n%%EOF\n');

    return new Blob(chunks, { type: 'application/pdf' });
  }

  function canvasToJpeg(canvas) {
    return new Promise((resolve, reject) => {
      canvas.toBlob(
        (blob) => (blob ? resolve(blob) : reject(new Error('Could not render PDF page'))),
        'image/jpeg',
        0.94
      );
    });
  }

  /* ---------------- main renderer ---------------- */

  async function buildPasswordPdf(rawEntries) {
    const entries = (Array.isArray(rawEntries) ? rawEntries : []).map((entry) => ({
      company: String(entry.company || ''),
      username: String(entry.username || ''),
      password: String(entry.password || ''),
      note: String(entry.note || ''),
    }));

    const dateText = formatDate(new Date());
    const pages = [];
    let page = null;
    let ctx = null;
    let pageNumber = 0;
    let y = 0;

    const closePage = async () => {
      if (!page) return;
      drawFooter(page.ctx, pageNumber);
      const blob = await canvasToJpeg(page.canvas);
      pages.push({ bytes: new Uint8Array(await blob.arrayBuffer()) });
      page = null;
      ctx = null;
    };

    const newPage = async (first) => {
      await closePage();
      page = makePage();
      ctx = page.ctx;
      pageNumber += 1;
      y = first
        ? drawCoverHeader(page.ctx, entries.length, dateText)
        : drawPageHeader(page.ctx);
    };

    const ensure = async (height) => {
      if (y + height > CONTENT_BOTTOM) await newPage(false);
    };

    await newPage(true);

    for (const entry of entries) {
      ctx.font = FONTS.company;
      const companyLines = wrapText(ctx, entry.company || 'Untitled', CONTENT_WIDTH);

      const email = labeledLayout(ctx, 'Email / Mobile', entry.username || '—', FONTS.value, 29);
      const password = labeledLayout(ctx, 'Password', entry.password || '—', FONTS.mono, 29);
      const note = entry.note ? labeledLayout(ctx, 'Note', entry.note, FONTS.note, 27) : null;

      const estimated =
        companyLines.length * 36 + email.height + password.height + (note ? note.height : 0) + 40 + 18;
      const fullPageSpace = CONTENT_BOTTOM - (MARGIN_TOP + 70);

      if (estimated <= fullPageSpace && y + estimated > CONTENT_BOTTOM) {
        await newPage(false);
      }

      ctx.fillStyle = COLORS.ink;
      ctx.font = FONTS.company;
      for (const line of companyLines) {
        await ensure(36);
        ctx.fillText(line, MARGIN_X, y);
        y += 36;
      }
      y += 6;

      await ensure(email.height);
      drawLabeled(ctx, email, MARGIN_X, y, FONTS.value, COLORS.ink);
      y += email.height + 6;

      await ensure(password.height);
      drawLabeled(ctx, password, MARGIN_X, y, FONTS.mono, COLORS.ink);
      y += password.height + 6;

      if (note) {
        await ensure(Math.max(24, note.lineHeight));
        ctx.font = FONTS.label;
        ctx.fillStyle = COLORS.muted;
        ctx.fillText(note.label, MARGIN_X, y + 1);

        for (let index = 0; index < note.lines.length; index += 1) {
          if (index > 0) await ensure(note.lineHeight);
          ctx.font = FONTS.note;
          ctx.fillStyle = COLORS.ink;
          ctx.fillText(note.lines[index], MARGIN_X + note.indent, y);
          y += note.lineHeight;
        }
        y += 4;
      }

      await ensure(34);
      ctx.strokeStyle = COLORS.line;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(MARGIN_X, y + 16);
      ctx.lineTo(MARGIN_X + CONTENT_WIDTH, y + 16);
      ctx.stroke();
      y += 32;
    }

    await closePage();
    return assemblePdf(pages);
  }

  window.PasswordPdf = { build: buildPasswordPdf };
})();
