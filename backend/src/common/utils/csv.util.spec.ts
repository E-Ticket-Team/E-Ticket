import { buildCsvString, sanitizeCsvCell } from './csv.util';

describe('csv.util', () => {
  it('escapes formula injection prefixes with a leading single quote', () => {
    expect(sanitizeCsvCell('=CMD("calc")')).toBe('"\'=CMD(""calc"")"');
    expect(sanitizeCsvCell('=1+1')).toBe("'=1+1");
    expect(sanitizeCsvCell('+SUM(A1:A2)')).toBe("'+SUM(A1:A2)");
    expect(sanitizeCsvCell('-2+3')).toBe("'-2+3");
    expect(sanitizeCsvCell('@RISK')).toBe("'@RISK");
    expect(sanitizeCsvCell('\tmalicious')).toBe("'\tmalicious");
  });

  it('quotes cells containing commas, quotes, or newlines cleanly with UTF-8 BOM', () => {
    const csv = buildCsvString(
      ['Name', 'Formula', 'Notes'],
      [
        ['Sok Dara', '=cmd|calc', 'Line 1, Line 2'],
        ['Vanna', 'Normal', 'Said "hi"'],
      ],
    );

    const lines = csv.split('\r\n');
    expect(lines[0]).toBe('\uFEFFName,Formula,Notes');
    expect(lines[1]).toBe('Sok Dara,\'=cmd|calc,"Line 1, Line 2"');
    expect(lines[2]).toBe('Vanna,Normal,"Said ""hi"""');
  });
});
