/* 전 직원 목록을 엑셀 파일(.xlsx)로. 칸 너비·줄 높이·색을 미리 맞춰 열자마자 글자가 다 보이게 함 */
const Sheet = (() => {
  const COLS = [['번호', 6], ['이름', 12], ['영문 직함', 18], ['목표', 30], ['실천 1', 36], ['실천 2', 36], ['실천 3', 36], ['상태', 14]];
  const LETTER = i => String.fromCharCode(65 + i);
  const esc = s => String(s).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const FONT = '<name val="맑은 고딕"/><family val="3"/><charset val="129"/>';

  // 칸 너비 안에서 몇 줄이 되는지 넉넉하게 어림 (한글 한 자 = 두 칸 조금 못 됨)
  function lines(text, width) {
    const size = s => [...s].reduce((n, c) => n + (c.charCodeAt(0) > 0x7f ? 1.8 : 1.1), 0);
    const room = width - 3;
    let n = 0;
    for (const para of String(text).split('\n')) {
      let used = 0; n++;
      for (const w of para.split(' ')) {
        const s = size(w);
        if (used && used + 1.1 + s > room) { n++; used = 0; }
        used += (used ? 1.1 : 0) + s;
        while (used > room) { n++; used -= room; }
      }
    }
    return n;
  }

  const cell = (ref, style, text) => `<c r="${ref}" s="${style}" t="inlineStr"><is><t xml:space="preserve">${esc(text)}</t></is></c>`;
  // [대괄호] 부분은 괄호를 빼고 카드처럼 빨간 굵은 글씨로
  function rich(ref, style, text) {
    const runs = text.split(/(\[[^\[\]]*\])/).filter(Boolean).map(p => {
      const red = /^\[.*\]$/s.test(p);
      const t = esc(red ? p.slice(1, -1) : p);
      return `<r><rPr>${red ? '<b/>' : ''}<sz val="11"/><color rgb="${red ? 'FFB3202F' : 'FF2B2B2E'}"/><rFont val="맑은 고딕"/><family val="3"/><charset val="129"/></rPr><t xml:space="preserve">${t}</t></r>`;
    });
    return `<c r="${ref}" s="${style}" t="inlineStr"><is>${runs.join('') || '<t></t>'}</is></c>`;
  }

  function make(entries, year) {
    const HEAD = 3, last = HEAD + entries.length, end = LETTER(COLS.length - 1);
    const sent = entries.filter(e => e.updated).length;
    const day = new Date().toLocaleDateString('ko-KR');
    const rows = [
      `<row r="1" ht="34" customHeight="1">${cell('A1', 1, `${year} 일강삼목 목표 카드`)}</row>`,
      `<row r="2" ht="22" customHeight="1">${cell('A2', 2, `모두 ${entries.length}명 · 본인이 보낸 카드 ${sent}명 · 초안 ${entries.length - sent}명 · ${day} 받음`)}</row>`,
      `<row r="${HEAD}" ht="28" customHeight="1">${COLS.map((c, i) => cell(LETTER(i) + HEAD, 3, c[0])).join('')}</row>`,
    ];
    entries.forEach((e, k) => {
      const r = HEAD + 1 + k;
      const when = e.updated ? '보냄\n' + new Date(e.updated).toLocaleString('ko-KR', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false }) : '초안';
      const v = [String(k + 1), e.name, e.title, e.goal, e.i1, e.i2, e.i3, when].map(x => String(x == null ? '' : x));
      const plain = v.map(x => x.replace(/[\[\]]/g, ''));
      const ht = Math.min(400, Math.max(2, ...plain.slice(0, 7).map((x, i) => lines(x, COLS[i][1]))) * 18 + 14);
      rows.push(`<row r="${r}" ht="${ht}" customHeight="1">` +
        `<c r="A${r}" s="4"><v>${k + 1}</v></c>` + cell('B' + r, 5, v[1]) + cell('C' + r, 4, v[2]) + rich('D' + r, 6, v[3]) +
        [4, 5, 6].map(i => rich(LETTER(i) + r, 6, v[i])).join('') + cell('H' + r, e.updated ? 4 : 7, v[7]) + '</row>');
    });
    const X = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
    const M = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main', R = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
    const P = 'http://schemas.openxmlformats.org/package/2006/', V = 'application/vnd.openxmlformats-officedocument.spreadsheetml.';
    const al = (h, wrap) => `<alignment horizontal="${h}" vertical="center"${wrap ? ' wrapText="1"' : ''}${h === 'left' && wrap ? ' indent="1"' : ''}/>`;
    const xf = (font, fill, border, a) => `<xf numFmtId="0" fontId="${font}" fillId="${fill}" borderId="${border}" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1">${a}</xf>`;
    const font = (sz, color, bold) => `<font>${bold ? '<b/>' : ''}<sz val="${sz}"/><color rgb="${color}"/>${FONT}</font>`;
    const side = t => `<${t} style="thin"><color rgb="FFCFCFCF"/></${t}>`;
    const files = {
      '[Content_Types].xml': `<Types xmlns="${P}content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="${V}sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="${V}worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="${V}styles+xml"/></Types>`,
      '_rels/.rels': `<Relationships xmlns="${P}relationships"><Relationship Id="rId1" Type="${R}/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
      'xl/workbook.xml': `<workbook xmlns="${M}" xmlns:r="${R}"><sheets><sheet name="일강삼목 ${esc(year)}" sheetId="1" r:id="rId1"/></sheets><definedNames><definedName name="_xlnm._FilterDatabase" localSheetId="0" hidden="1">'일강삼목 ${esc(year)}'!$A$${HEAD}:$${end}$${last}</definedName><definedName name="_xlnm.Print_Titles" localSheetId="0">'일강삼목 ${esc(year)}'!$${HEAD}:$${HEAD}</definedName></definedNames></workbook>`,
      'xl/_rels/workbook.xml.rels': `<Relationships xmlns="${P}relationships"><Relationship Id="rId1" Type="${R}/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="${R}/styles" Target="styles.xml"/></Relationships>`,
      'xl/styles.xml': `<styleSheet xmlns="${M}"><fonts count="6">${font(11, 'FF2B2B2E')}${font(18, 'FF2B2B2E', 1)}${font(11, 'FF77777A')}${font(11, 'FFFFFFFF', 1)}${font(12, 'FF2B2B2E', 1)}${font(11, 'FFB3202F')}</fonts>` +
        `<fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF2B2B2E"/><bgColor indexed="64"/></patternFill></fill></fills>` +
        `<borders count="2"><border><left/><right/><top/><bottom/><diagonal/></border><border>${side('left')}${side('right')}${side('top')}${side('bottom')}<diagonal/></border></borders>` +
        `<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>` +
        `<cellXfs count="8">${xf(0, 0, 0, al('left'))}${xf(1, 0, 0, al('left'))}${xf(2, 0, 0, al('left'))}${xf(3, 2, 1, al('center'))}${xf(0, 0, 1, al('center', 1))}${xf(4, 0, 1, al('center', 1))}${xf(0, 0, 1, al('left', 1))}${xf(5, 0, 1, al('center', 1))}</cellXfs>` +
        `<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`,
      'xl/worksheets/sheet1.xml': `<worksheet xmlns="${M}"><sheetPr><pageSetUpPr fitToPage="1"/></sheetPr><dimension ref="A1:${end}${last}"/>` +
        `<sheetViews><sheetView showGridLines="0" workbookViewId="0"><pane xSplit="2" ySplit="${HEAD}" topLeftCell="C${HEAD + 1}" activePane="bottomRight" state="frozen"/><selection pane="bottomRight" activeCell="C${HEAD + 1}" sqref="C${HEAD + 1}"/></sheetView></sheetViews><sheetFormatPr defaultRowHeight="18"/>` +
        `<cols>${COLS.map((c, i) => `<col min="${i + 1}" max="${i + 1}" width="${c[1]}" customWidth="1"/>`).join('')}</cols><sheetData>${rows.join('')}</sheetData><autoFilter ref="A${HEAD}:${end}${last}"/>` +
        `<printOptions horizontalCentered="1"/><pageMargins left="0.4" right="0.4" top="0.5" bottom="0.5" header="0.3" footer="0.3"/><pageSetup paperSize="9" orientation="landscape" fitToWidth="1" fitToHeight="0"/><headerFooter><oddFooter>&amp;C&amp;P / &amp;N</oddFooter></headerFooter></worksheet>`,
    };
    const enc = new TextEncoder();
    const zip = Zip.make(Object.entries(files).map(([name, xml]) => ({ name, data: enc.encode(X + xml) })));
    return new Blob([zip], { type: V + 'sheet' });
  }
  return { make };
})();
