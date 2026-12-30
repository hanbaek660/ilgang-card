/* 전 직원 목록을 엑셀 파일(.xlsx)로. 회사 "35카드" 파일과 같은 틀 (로고 · 제목 · 이름/내용/비고) */
const Sheet = (() => {
  // 영문 직함 → 이름 앞에 붙는 직급. 목록에 없으면 적은 그대로 씀
  const RANK = {
    'ceo': '대표', 'president': '사장', 'vice president': '부사장', 'director': '소장', 'research director': '연구소장',
    'design manager': 'DM', 'project manager': 'PM', 'project leader': 'PL', 'project designer': 'PD', 'team leader': '팀장',
  };
  const WIDTH = [16, 20.625, 11.875, 13.625, 34, 11.875]; // A ~ F (내용은 B~E 를 합친 칸)
  const BODY = WIDTH[1] + WIDTH[2] + WIDTH[3] + WIDTH[4];
  const LETTERS = ['A', 'B', 'C', 'D', 'E', 'F'];
  const HEAD = 4;
  const esc = s => String(s).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const one = s => String(s == null ? '' : s).replace(/\s*\n\s*/g, ' ').trim();
  const rank = e => { const t = one(e.title); return RANK[t.toLowerCase()] || t; };

  // 칸 너비 안에서 몇 줄이 되는지 넉넉하게 어림
  function lines(text, room) {
    let n = 1, used = 0;
    for (const w of text.split(' ')) {
      const s = [...w].reduce((k, c) => k + (c.charCodeAt(0) > 0x7f ? 1.8 : 1.1), 0);
      if (used && used + 1 + s > room) { n++; used = 0; }
      used += (used ? 1 : 0) + s;
      while (used > room) { n++; used -= room; }
    }
    return n;
  }

  const blank = (ref, s) => `<c r="${ref}" s="${s}"/>`;
  const cell = (ref, s, text) => `<c r="${ref}" s="${s}" t="inlineStr"><is><t xml:space="preserve">${esc(text)}</t></is></c>`;
  const run = (text, red) => `<r><rPr><b/><sz val="10"/><color rgb="${red ? 'FFFF0000' : 'FF000000'}"/><rFont val="맑은 고딕"/><family val="3"/><charset val="129"/></rPr><t xml:space="preserve">${esc(text)}</t></r>`;

  // runsOf(글) → [{t, hl}] : 카드에서 빨갛게 나오는 곳을 엑셀에서도 똑같이 빨갛게
  function make(entries, year, logo, runsOf) {
    const last = HEAD + entries.length, name = `${year} 일강삼목`;
    const rows = [
      `<row r="1" ht="20.1" customHeight="1">${blank('A1', 1)}${cell('B1', 2, `한백 임직원 ${year} 일강삼목(본사)`)}${LETTERS.slice(2).map(l => blank(l + 1, 2)).join('')}</row>`,
      `<row r="2" ht="30" customHeight="1">${blank('A2', 1)}${LETTERS.slice(1).map(l => blank(l + 2, 2)).join('')}</row>`,
      `<row r="3" ht="9.95" customHeight="1"/>`,
      `<row r="${HEAD}" ht="20.1" customHeight="1">${cell('A4', 3, '이름')}${cell('B4', 4, '내용')}${['C', 'D', 'E'].map(l => blank(l + 4, 4)).join('')}${cell('F4', 5, '비고')}</row>`,
    ];
    const merges = ['A1:A2', 'B1:F2', 'A3:F3', 'B4:E4'];
    entries.forEach((e, k) => {
      const r = HEAD + 1 + k, end = r === last ? 3 : 0; // 마지막 줄은 아래 테두리를 굵게
      const goal = one(e.goal);
      const items = [e.i1, e.i2, e.i3].map(one);
      const parts = [], plain = [];
      if (goal) { parts.push([{ t: '목표  ' }].concat(runsOf(goal, false))); }
      items.forEach((t, i) => { if (t) parts.push([{ t: `${i + 1}.  ` }].concat(runsOf(t, true))); });
      parts.forEach(p => plain.push(p.map(x => x.t).join('')));
      const count = plain.reduce((n, t) => n + lines(t, BODY - 6), 0);
      const ht = Math.min(400, Math.max(50.1, count * 14.5 + 14));
      const body = parts.map((p, i) => p.map((x, j) => run((i && !j ? '\n' : '') + x.t, x.hl)).join('')).join('');
      rows.push(`<row r="${r}" ht="${ht}" customHeight="1">${cell('A' + r, 6 + end, [rank(e), e.name].filter(Boolean).join(' '))}` +
        (body ? `<c r="B${r}" s="${7 + end}" t="inlineStr"><is>${body}</is></c>` : blank('B' + r, 7 + end)) +
        ['C', 'D', 'E'].map(l => blank(l + r, 7 + end)).join('') + (e.updated ? blank('F' + r, 8 + end) : cell('F' + r, 8 + end, '미제출')) + '</row>');
      merges.push(`B${r}:E${r}`);
    });

    const X = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
    const M = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main', R = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
    const P = 'http://schemas.openxmlformats.org/package/2006/', V = 'application/vnd.openxmlformats-officedocument.', DM = 'http://schemas.openxmlformats.org/drawingml/2006/';
    const font = (sz, bold, face) => `<font>${bold ? '<b/>' : ''}<sz val="${sz}"/><color rgb="FF000000"/><name val="${face || '맑은 고딕'}"/><family val="3"/><charset val="129"/></font>`;
    const border = (...s) => '<border>' + ['left', 'right', 'top', 'bottom'].map((t, i) => (s[i] ? `<${t} style="${s[i]}"><color auto="1"/></${t}>` : `<${t}/>`)).join('') + '<diagonal/></border>';
    const xf = (f, fill, b, h) => `<xf numFmtId="0" fontId="${f}" fillId="${fill}" borderId="${b}" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="${h}" vertical="center" wrapText="1"${h === 'left' ? ' indent="1"' : ''}/></xf>`;
    const rel = (id, type, target) => `<Relationship Id="${id}" Type="${R}/${type}" Target="${target}"/>`;
    const rels = s => `<Relationships xmlns="${P}relationships">${s}</Relationships>`;
    const part = (p, t) => `<Override PartName="${p}" ContentType="${V}${t}+xml"/>`;
    const files = {
      '[Content_Types].xml': `<Types xmlns="${P}content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="jpg" ContentType="image/jpeg"/>${part('/xl/workbook.xml', 'spreadsheetml.sheet.main')}${part('/xl/worksheets/sheet1.xml', 'spreadsheetml.worksheet')}${part('/xl/styles.xml', 'spreadsheetml.styles')}${logo ? part('/xl/drawings/drawing1.xml', 'drawing') : ''}</Types>`,
      '_rels/.rels': rels(rel('rId1', 'officeDocument', 'xl/workbook.xml')),
      'xl/workbook.xml': `<workbook xmlns="${M}" xmlns:r="${R}"><sheets><sheet name="${esc(name)}" sheetId="1" r:id="rId1"/></sheets><definedNames><definedName name="_xlnm.Print_Area" localSheetId="0">'${esc(name)}'!$A$1:$F$${last}</definedName><definedName name="_xlnm.Print_Titles" localSheetId="0">'${esc(name)}'!$${HEAD}:$${HEAD}</definedName></definedNames></workbook>`,
      'xl/_rels/workbook.xml.rels': rels(rel('rId1', 'worksheet', 'worksheets/sheet1.xml') + rel('rId2', 'styles', 'styles.xml')),
      'xl/styles.xml': `<styleSheet xmlns="${M}"><fonts count="4">${font(10)}${font(18, 1)}${font(9, 1)}${font(10, 0, 'HY울릉도M')}</fonts>` +
        `<fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FFD9D9D9"/><bgColor indexed="64"/></patternFill></fill></fills>` +
        `<borders count="11">${border()}${border('medium', 'medium', 'medium', 'medium')}${border('medium', 'thin', 'medium', 'double')}${border('thin', 'thin', 'medium', 'double')}${border('thin', 'medium', 'medium', 'double')}` +
        `${border('medium', 'thin', 'thin', 'thin')}${border('thin', 'thin', 'thin', 'thin')}${border('thin', 'medium', 'thin', 'thin')}${border('medium', 'thin', 'thin', 'medium')}${border('thin', 'thin', 'thin', 'medium')}${border('thin', 'medium', 'thin', 'medium')}</borders>` +
        `<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>` +
        `<cellXfs count="12">${xf(0, 0, 0, 'general')}${xf(0, 0, 1, 'center')}${xf(1, 0, 1, 'center')}${xf(2, 2, 2, 'center')}${xf(2, 2, 3, 'center')}${xf(2, 2, 4, 'center')}` +
        `${xf(3, 0, 5, 'center')}${xf(0, 0, 6, 'left')}${xf(0, 0, 7, 'center')}${xf(3, 0, 8, 'center')}${xf(0, 0, 9, 'left')}${xf(0, 0, 10, 'center')}</cellXfs>` +
        `<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`,
      'xl/worksheets/sheet1.xml': `<worksheet xmlns="${M}" xmlns:r="${R}"><dimension ref="A1:F${last}"/><sheetViews><sheetView workbookViewId="0"><pane ySplit="${HEAD}" topLeftCell="A${HEAD + 1}" activePane="bottomLeft" state="frozen"/><selection pane="bottomLeft" activeCell="A${HEAD + 1}" sqref="A${HEAD + 1}"/></sheetView></sheetViews><sheetFormatPr defaultRowHeight="16.5"/>` +
        `<cols>${WIDTH.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join('')}</cols><sheetData>${rows.join('')}</sheetData><mergeCells count="${merges.length}">${merges.map(m => `<mergeCell ref="${m}"/>`).join('')}</mergeCells>` +
        `<printOptions horizontalCentered="1"/><pageMargins left="0.236" right="0.236" top="0.5" bottom="0.6" header="0.315" footer="0.315"/><pageSetup paperSize="9" scale="84" orientation="portrait"/><headerFooter><oddFooter>&amp;C&amp;"맑은 고딕,Regular"&amp;6(주)한백건축사사무소</oddFooter></headerFooter>${logo ? '<drawing r:id="rId1"/>' : ''}</worksheet>`,
    };
    if (logo) {
      files['xl/worksheets/_rels/sheet1.xml.rels'] = rels(rel('rId1', 'drawing', '../drawings/drawing1.xml'));
      files['xl/drawings/_rels/drawing1.xml.rels'] = rels(rel('rId1', 'image', '../media/logo.jpg'));
      files['xl/drawings/drawing1.xml'] = `<xdr:wsDr xmlns:xdr="${DM}spreadsheetDrawing" xmlns:a="${DM}main"><xdr:oneCellAnchor><xdr:from><xdr:col>0</xdr:col><xdr:colOff>130000</xdr:colOff><xdr:row>0</xdr:row><xdr:rowOff>47625</xdr:rowOff></xdr:from><xdr:ext cx="959826" cy="549519"/>` +
        `<xdr:pic><xdr:nvPicPr><xdr:cNvPr id="2" name="로고"/><xdr:cNvPicPr><a:picLocks noChangeAspect="1"/></xdr:cNvPicPr></xdr:nvPicPr><xdr:blipFill><a:blip xmlns:r="${R}" r:embed="rId1"/><a:stretch><a:fillRect/></a:stretch></xdr:blipFill><xdr:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="959826" cy="549519"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></xdr:spPr></xdr:pic><xdr:clientData/></xdr:oneCellAnchor></xdr:wsDr>`;
    }
    const enc = new TextEncoder();
    const list = Object.entries(files).map(([n, xml]) => ({ name: n, data: enc.encode(X + xml) }));
    if (logo) list.push({ name: 'xl/media/logo.jpg', data: logo });
    return new Blob([Zip.make(list)], { type: V + 'spreadsheetml.sheet' });
  }
  return { make };
})();
