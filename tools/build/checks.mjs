// Elections used only to check a rule against the country that really uses it.
import { raw, text, csv, table } from './common.mjs';

const JP = { 自由民主党: 'Liberal Democratic Party', 立憲民主党: 'Constitutional Democratic Party', 公明党: 'Komeito', 日本維新の会: 'Japan Innovation Party', 国民民主党: 'Democratic Party for the People', れいわ新選組: 'Reiwa Shinsengumi', 参政党: 'Sanseito', 日本共産党: 'Japanese Communist Party', 日本保守党: 'Conservative Party of Japan', 社会民主党: 'Social Democratic Party', 中道改革連合: 'Centrist Reform Alliance', チームみらい: 'Team Mirai', '減税日本・ゆうこく連合': 'Genzei Nippon and Yukoku Alliance', 安楽死制度を考える会: 'Euthanasia system party', みんなでつくる党: 'Minna de Tsukuru Party' };
const BLOCK = { 北海道: 'Hokkaido', 東北: 'Tohoku', 北関東: 'North Kanto', 南関東: 'South Kanto', 東京: 'Tokyo', 東京都: 'Tokyo', 北陸信越: 'Hokuriku-Shinetsu', 東海: 'Tokai', 近畿: 'Kinki', 中国: 'Chugoku', 四国: 'Shikoku', 九州: 'Kyushu' };

/** `states` is the sheet from the Federal Election Commission as rows of text. */
export default function (states) {
  const nl = table(text(raw('netherlands', 'tk2025.csv'))).filter(r => r.party[0] !== '#').map(r => [r.party, +r.votes, +r.seats]);
  const es = new Map();
  for (const r of table(text(raw('spain', 'congress_2023_by_province.csv')))) { if (!es.has(r.constituency)) es.set(r.constituency, { n: r.constituency, valid: 0, p: [] }); es.get(r.constituency).p.push([r.party.replace(/\s+\d$/, ''), +r.votes, +r.seats || 0]); }
  for (const r of table(text(raw('spain', 'congress_2023_province_totals.csv')))) if (r.item === 'Valid votes') es.get(r.constituency).valid = +r.votes;
  const jp = {};
  for (const r of table(text(raw('japan', 'proportional_by_block.csv')))) {
    const y = (jp[r.year] ||= []); let b = y.find(x => x.n === BLOCK[r.block]);
    if (!BLOCK[r.block] || !JP[r.party]) throw new Error('No English name for ' + r.block + ' ' + r.party);
    if (!b) y.push(b = { n: BLOCK[r.block], p: [] });
    b.p.push([JP[r.party], +r.votes, +r.seats]);
  }
  const solo = {}; for (const r of table(text(raw('japan', 'single_member_national.csv')))) (solo[r.year] ||= []).push([JP[r.party] || (/無所属/.test(r.party) ? 'Independents' : r.party), +r.votes, +r.seats]);
  const gr = table(text(raw('greece', 'parliament_june_2023.csv'))).filter(r => r.party[0] !== '#' && +r.votes).map(r => [r.party, +r.votes, +r.seats]);
  const sp = {};
  for (const r of table(text(raw('scotland-parliament', 'region_summary.csv')))) { const y = (sp[r.year] ||= []); let g = y.find(x => x.n === r.region); if (!g) y.push(g = { n: r.region, p: [] }); g.p.push([r.party, +r.list_votes || 0, +r.constituency_seats || 0, +r.list_seats || 0]); }
  return { netherlands: nl, spain: [...es.values()], japan: jp, japanSingle: solo, greece: gr, scotland: sp, usa: states };
}
