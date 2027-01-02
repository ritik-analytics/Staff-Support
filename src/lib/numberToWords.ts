const ONES_EN = [
  '', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine',
  'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen',
  'Seventeen', 'Eighteen', 'Nineteen',
];
const TENS_EN = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];

function twoDigitEn(n: number): string {
  if (n < 20) return ONES_EN[n];
  const t = Math.floor(n / 10);
  const o = n % 10;
  return `${TENS_EN[t]}${o ? ` ${ONES_EN[o]}` : ''}`;
}

export function amountInWordsEn(rawAmount: number): string {
  const n = Math.max(0, Math.round(rawAmount));
  if (n === 0) return 'Rupees Zero Only';
  const parts: string[] = [];
  const crore = Math.floor(n / 10000000);
  const lakh = Math.floor((n % 10000000) / 100000);
  const thousand = Math.floor((n % 100000) / 1000);
  const hundred = Math.floor((n % 1000) / 100);
  const rest = n % 100;

  if (crore) parts.push(`${amountPartEn(crore)} Crore`);
  if (lakh) parts.push(`${twoDigitEn(lakh)} Lakh`);
  if (thousand) parts.push(`${twoDigitEn(thousand)} Thousand`);
  if (hundred) parts.push(`${ONES_EN[hundred]} Hundred`);
  if (rest) parts.push(twoDigitEn(rest));

  return `Rupees ${parts.join(' ')} Only`;
}

function amountPartEn(n: number): string {
  if (n < 100) return twoDigitEn(n);
  const h = Math.floor(n / 100);
  const r = n % 100;
  return `${ONES_EN[h]} Hundred${r ? ` ${twoDigitEn(r)}` : ''}`;
}

export function amountInWordsHi(rawAmount: number): string {
  const n = Math.max(0, Math.round(rawAmount));
  if (n === 0) return 'शून्य रुपये मात्र';
  const formatted = n.toLocaleString('en-IN');
  return `${formatted} रुपये मात्र (${amountInWordsEn(n)})`;
}
