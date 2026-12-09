export type Celula = string | number;

// Evita que o Excel execute como fórmula um texto digitado por usuário (=, +, -, @).
const seguro = (s: string) => (/^[=+\-@\t\r]/.test(s) ? `'${s}` : s);

/** CSV com ponto e vírgula e BOM: abre direto no Excel em português, com acentos corretos. */
export function baixarCsv(nomeArquivo: string, colunas: string[], linhas: Celula[][]) {
  const esc = (c: Celula) => {
    const s = typeof c === 'string' ? seguro(c) : String(c);
    return /[;"\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const corpo = [colunas, ...linhas].map((l) => l.map(esc).join(';')).join('\r\n');
  const blob = new Blob(['\uFEFF' + corpo], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = nomeArquivo;
  document.body.appendChild(a); a.click(); a.remove();
  URL.revokeObjectURL(url);
}
