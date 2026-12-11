/* 근무지·거주지 선택지(구 단위)와 옛 값 → 구 맞추기. Index(지도·필터)와 My Page(정보 수정)만 불러온다.
 * 구글폼 2개(Index 가입 신청서, 서울 유스클럽 가입 신청서)의 드롭다운도 이 목록과 똑같이 둔다. */
(function () {
  const SEOUL = ["강남구", "강동구", "강북구", "강서구", "관악구", "광진구", "구로구", "금천구", "노원구", "도봉구", "동대문구", "동작구", "마포구",
    "서대문구", "서초구", "성동구", "성북구", "송파구", "양천구", "영등포구", "용산구", "은평구", "종로구", "중구", "중랑구"];
  const GG = ["성남 분당구", "성남 수정구", "성남 중원구", "용인 수지구", "용인 기흥구", "과천시", "하남시"];
  const ETC = ["경기·인천 기타", "지방", "해외"];
  const ALL = SEOUL.concat(GG, ETC);
  /* 예전 신청서의 '지역' 보기와 자유 입력 → 구. 앞에 있는 낱말이 먼저 맞는다. */
  const KW = [["판교", "성남 분당구"], ["분당", "성남 분당구"], ["정자", "성남 분당구"], ["서현", "성남 분당구"], ["수정구", "성남 수정구"], ["중원구", "성남 중원구"],
    ["수지", "용인 수지구"], ["기흥", "용인 기흥구"], ["과천", "과천시"], ["하남", "하남시"], ["미사", "하남시"],
    ["역삼", "강남구"], ["삼성", "강남구"], ["선릉", "강남구"], ["강남", "강남구"], ["교대", "서초구"], ["서초", "서초구"], ["잠실", "송파구"], ["송파", "송파구"],
    ["성수", "성동구"], ["건대", "광진구"], ["광화문", "종로구"], ["종로", "종로구"], ["을지로", "중구"], ["명동", "중구"], ["시청", "중구"],
    ["서울역", "용산구"], ["용산", "용산구"], ["여의도", "영등포구"], ["상암", "마포구"], ["DMC", "마포구"], ["홍대", "마포구"], ["합정", "마포구"], ["공덕", "마포구"], ["마포", "마포구"],
    ["마곡", "강서구"], ["구로", "구로구"], ["가산", "금천구"], ["가디", "금천구"], ["목동", "양천구"],
    ["해외", "해외"], ["지방", "지방"], ["경기", "경기·인천 기타"], ["인천", "경기·인천 기타"], ["수도권", "경기·인천 기타"]];
  const BY_LEN = SEOUL.slice().sort((a, b) => b.length - a.length);
  function guOf(v) {
    const s = String(v || "").trim();
    if (!s) return "";
    if (ALL.includes(s)) return s;
    const g = BY_LEN.find(x => s.includes(x)); if (g) return g;
    let best = null, at = 1e9;
    KW.forEach(([k, gu]) => { const i = s.indexOf(k); if (i >= 0 && i < at) { at = i; best = gu; } });
    return best || "";
  }
  /* 정보 수정 화면의 드롭다운. 목록에 없는 예전 값은 가장 가까운 구를 골라 두고, 못 찾으면 그대로 보여 준다. */
  function select(id, cur) {
    const v = guOf(cur), keep = cur && !v ? String(cur) : "";
    const opt = x => `<option${x === v ? " selected" : ""}>${x}</option>`;
    return `<select id="${id}"><option value="">선택 안 함</option>${keep ? `<option selected>${keep.replace(/[<>&"]/g, "")}</option>` : ""}`
      + `<optgroup label="서울">${SEOUL.map(opt).join("")}</optgroup><optgroup label="경기 (판교는 성남 분당구)">${GG.map(opt).join("")}</optgroup><optgroup label="그 밖">${ETC.map(opt).join("")}</optgroup></select>`;
  }
  window.YCLB_LOC = { SEOUL, GG, ETC, ALL, guOf, select };
})();
