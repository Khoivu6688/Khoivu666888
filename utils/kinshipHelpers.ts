export interface KinshipResult {
  /** Person A gọi Person B là gì */
  aCallsB: string;
  /** Person B gọi Person A là gì */
  bCallsA: string;
  /** Mô tả chi tiết nhánh quan hệ */
  description: string;
  /** Số bậc cách nhau */
  distance: number;
  /** Các bước quan hệ chi tiết */
  pathLabels: string[];
}

export interface PersonNode {
  id: string;
  full_name: string;
  gender: "male" | "female" | "other";
  birth_year: number | null;
  birth_order: number | null;
  generation: number | null;
  is_in_law: boolean;
}

interface RelEdge {
  type: "marriage" | "biological_child" | "adopted_child" | string;
  person_a: string;
  person_b: string;
}

// ── Helpers ──────────────────────────────────────────────────────────

/**
 * So sánh thứ bậc giữa hai người (cùng bố mẹ hoặc cùng thế hệ)
 * Ưu tiên: Thứ tự sinh (birth_order) -> Năm sinh (birth_year)
 */
function compareSeniority(
  a: PersonNode,
  b: PersonNode,
): "senior" | "junior" | "equal" {
  if (a.id === b.id) return "equal";

  if (a.birth_order != null && b.birth_order != null) {
    if (a.birth_order < b.birth_order) return "senior";
    if (a.birth_order > b.birth_order) return "junior";
  }

  if (a.birth_year != null && b.birth_year != null) {
    if (a.birth_year < b.birth_year) return "senior";
    if (a.birth_year > b.birth_year) return "junior";
  }

  return "equal";
}

// ── Vietnamese Terminology Constants ──────────────────────────────────────

const ANCESTORS = [
  "",
  "Bố/Mẹ",
  "Ông/Bà",
  "Cụ",
  "Kỵ",
];

const DESCENDANTS = [
  "",
  "Con",
  "Cháu",
  "Chắt",
  "Chút",
  "Chít",
];

/**
 * Danh xưng trực hệ.
 *
 * depth:
 * 1 = bố/mẹ
 * 2 = ông/bà
 * 3 = cụ
 * 4 = kỵ
 *
 * Từ đời 5 trở lên không tự chế một danh xưng mới. Dùng mô tả
 * "Tổ tiên đời thứ N" để tránh tạo ra những cách gọi không chuẩn.
 */
function getDirectAncestorTerm(
  depth: number,
  gender: "male" | "female" | "other",
  isPaternal: boolean,
): string {
  const side = isPaternal ? "nội" : "ngoại";

  if (depth === 1) {
    if (gender === "male") return "Bố";
    if (gender === "female") return "Mẹ";
    return "Bố/Mẹ";
  }

  if (depth === 2) {
    if (gender === "male") return `Ông ${side}`;
    if (gender === "female") return `Bà ${side}`;
    return `Ông/Bà ${side}`;
  }

  if (depth === 3) {
    if (gender === "male") return `Cụ ông ${side}`;
    if (gender === "female") return `Cụ bà ${side}`;
    return `Cụ ${side}`;
  }

  if (depth === 4) {
    if (gender === "male") return `Ông kỵ ${side}`;
    if (gender === "female") return `Bà kỵ ${side}`;
    return `Kỵ ${side}`;
  }

  return `Tổ tiên đời thứ ${depth}`;
}

function getDirectDescendantTerm(depth: number): string {
  return DESCENDANTS[depth] || `Hậu duệ đời thứ ${depth}`;
}

/**
 * Xác định người anh/chị/em của một người thuộc bên nội/ngoại.
 *
 * - Bên nội: anh/chị = Bác; em trai = Chú; em gái = Cô
 * - Bên ngoại: anh/chị = Bác; em trai = Cậu; em gái = Dì
 */
function getCollateralSiblingTerm(
  side: "paternal" | "maternal",
  relativeGender: "male" | "female" | "other",
  seniority: "senior" | "junior" | "equal",
  prefix: string = "",
): string {
  let base: string;

  if (seniority === "equal") {
    return prefix ? `Anh/chị/em của ${prefix}` : "Anh/chị/em";
  }

  if (seniority === "senior") {
    base = "Bác";
  } else if (side === "paternal") {
    if (relativeGender === "male") base = "Chú";
    else if (relativeGender === "female") base = "Cô";
    else base = "Người thân";
  } else {
    if (relativeGender === "male") base = "Cậu";
    else if (relativeGender === "female") base = "Dì";
    else base = "Người thân";
  }

  if (!prefix) return base;

  // Ví dụ:
  // Ông bác, Ông chú, Bà cô, Ông cậu, Bà dì.
  return `${prefix} ${base.toLowerCase()}`;
}

/**
 * Prefix cho anh/chị/em của tổ tiên ở thế hệ cao hơn.
 * Không cố tạo danh xưng cho những đời quá xa; từ đời 5 trở lên
 * dùng mô tả rõ quan hệ thay vì một từ xưng hô giả định.
 */
function getAncestorGenerationPrefix(
  ancestorDepth: number,
  gender: "male" | "female" | "other",
  isPaternal: boolean,
): string {
  if (ancestorDepth === 1) return "";
  if (ancestorDepth === 2) return gender === "female" ? "Bà" : "Ông";
  if (ancestorDepth === 3) return "Cụ";
  if (ancestorDepth === 4) return gender === "female" ? "Bà kỵ" : "Ông kỵ";
  return getDirectAncestorTerm(ancestorDepth, gender, isPaternal);
}

/**
 * Danh xưng cho người là anh/chị/em của một tổ tiên.
 *
 * Ví dụ:
 * A -> Ông nội -> B
 * nếu B là em trai của Ông nội => "Ông chú".
 */
function getCollateralAncestorTerm(
  ancestorDepth: number,
  relativeGender: "male" | "female" | "other",
  seniority: "senior" | "junior" | "equal",
  isPaternal: boolean,
): string {
  const prefix = getAncestorGenerationPrefix(
    ancestorDepth,
    relativeGender,
    isPaternal,
  );

  if (ancestorDepth <= 3) {
    return getCollateralSiblingTerm(
      isPaternal ? "paternal" : "maternal",
      relativeGender,
      seniority,
      prefix,
    );
  }

  const ancestorTerm = getDirectAncestorTerm(
    ancestorDepth,
    relativeGender,
    isPaternal,
  );

  if (seniority === "senior") {
    return `Anh/chị của ${ancestorTerm}`;
  }

  if (seniority === "junior") {
    return `Em của ${ancestorTerm}`;
  }

  return `Anh/chị/em của ${ancestorTerm}`;
}

// ── Core Algorithm ──────────────────────────────────────────────────────────

/**
 * Giải quyết danh xưng huyết thống giữa A và B
 */
function resolveBloodTerms(
  depthA: number,
  depthB: number,
  personA: PersonNode,
  personB: PersonNode,
  pathA: PersonNode[],
  pathB: PersonNode[],
): [string, string, string] {
  const genderA = personA.gender;
  const genderB = personB.gender;

  // path kết thúc ở người con trực tiếp của LCA.
  const branchA = pathA[pathA.length - 1];
  const branchB = pathB[pathB.length - 1];

  // Nội/ngoại được xác định từ cha/mẹ trực tiếp của chính A/B,
  // không phải từ giới tính của nhánh tại LCA. Ví dụ: bà nội vẫn là
  // nhánh nội dù người đi từ LCA xuống là nữ.
  const isPaternalA = pathA[1]?.gender === "male";

  // 1. QUAN HỆ TRỰC HỆ
  if (depthA === 0) {
    const firstParentOfB = pathB[1];

    if (!firstParentOfB) {
      return ["Hậu duệ", "Tiền bối", "Quan hệ Trực hệ"];
    }

    const isPaternal = firstParentOfB.gender === "male";

    return [
      getDirectDescendantTerm(depthB),
      getDirectAncestorTerm(depthB, genderA, isPaternal),
      "Quan hệ Trực hệ",
    ];
  }

  if (depthB === 0) {
    const firstParentOfA = pathA[1];

    if (!firstParentOfA) {
      return ["Tiền bối", "Hậu duệ", "Quan hệ Trực hệ"];
    }

    const isPaternal = firstParentOfA.gender === "male";

    return [
      getDirectAncestorTerm(depthA, genderB, isPaternal),
      getDirectDescendantTerm(depthA),
      "Quan hệ Trực hệ",
    ];
  }

  if (!branchA || !branchB) {
    return ["Họ hàng", "Họ hàng", "Quan hệ họ hàng"];
  }

  // So sánh hai nhánh trực tiếp dưới LCA.
  // Nếu A-branch lớn tuổi hơn B-branch thì B-branch là em của A-branch.
  const branchSeniority = compareSeniority(branchA, branchB);
  const isPaternal = isPaternalA;

  // 2. ANH CHỊ EM RUỘT
  if (depthA === 1 && depthB === 1) {
    const seniority = compareSeniority(personA, personB);

    if (seniority === "senior") {
      return [
        genderB === "female" ? "Em gái" : genderB === "male" ? "Em trai" : "Em",
        genderA === "female" ? "Chị gái" : genderA === "male" ? "Anh trai" : "Anh/chị",
        "Anh chị em ruột",
      ];
    }

    if (seniority === "junior") {
      return [
        genderB === "female" ? "Chị gái" : genderB === "male" ? "Anh trai" : "Anh/chị",
        genderA === "female" ? "Em gái" : genderA === "male" ? "Em trai" : "Em",
        "Anh chị em ruột",
      ];
    }

    return ["Anh/chị/em", "Anh/chị/em", "Anh chị em ruột"];
  }

  // 3. BÁC / CHÚ / CÔ / CẬU / DÌ
  //
  // A ở dưới một nhánh của LCA, B là anh/chị/em của nhánh đó.
  // Ví dụ:
  //   depthA=2: A là cháu của LCA, B là anh/chị/em của bố/mẹ A.
  //   depthA=3: B là anh/chị/em của ông/bà A -> ông bác/ông chú/bà cô...
  if (depthA > 1 && depthB === 1) {
    const relativeSeniority =
      branchSeniority === "senior"
        ? "junior"
        : branchSeniority === "junior"
          ? "senior"
          : "equal";

    const termForB = getCollateralAncestorTerm(
      depthA - 1,
      genderB,
      relativeSeniority,
      isPaternal,
    );

    // B cách A:
    // depthA=2 -> B là bác/chú/cô/cậu/dì, A là cháu của B.
    // depthA=3 -> B là ông bác/ông chú..., A là chắt của B.
    const aDescendantTerm = getDirectDescendantTerm(depthA);

    return [
      termForB,
      aDescendantTerm,
      isPaternal ? "Bên Nội" : "Bên Ngoại",
    ];
  }

  // Đảo chiều của trường hợp trên.
  if (depthA === 1 && depthB > 1) {
    const [bCallsA, aCallsB, desc] = resolveBloodTerms(
      depthB,
      depthA,
      personB,
      personA,
      pathB,
      pathA,
    );

    return [aCallsB, bCallsA, desc];
  }

  // 4. ANH EM HỌ / HỌ HÀNG LỆCH ĐỜI
  if (depthA > 1 && depthB > 1) {
    if (depthA === depthB) {
      if (branchSeniority === "senior") {
        return [
          "Em họ",
          genderA === "female" ? "Chị họ" : genderA === "male" ? "Anh họ" : "Anh/chị họ",
          `Anh em họ ${isPaternal ? "nội" : "ngoại"}`,
        ];
      }

      if (branchSeniority === "junior") {
        return [
          genderB === "female" ? "Chị họ" : genderB === "male" ? "Anh họ" : "Anh/chị họ",
          "Em họ",
          `Anh em họ ${isPaternal ? "nội" : "ngoại"}`,
        ];
      }

      return [
        "Anh/chị/em họ",
        "Anh/chị/em họ",
        `Anh em họ ${isPaternal ? "nội" : "ngoại"}`,
      ];
    }

    const genDiff = depthA - depthB;

    if (genDiff > 0) {
      // B hơn A một thế hệ: B là anh/chị/em họ của cha/mẹ A.
      // Danh xưng dùng chính quy tắc Bác/Chú/Cô/Cậu/Dì + "họ".
      if (genDiff === 1) {
        const relativeSeniority =
          branchSeniority === "senior"
            ? "junior"
            : branchSeniority === "junior"
              ? "senior"
              : "equal";

        const base = getCollateralSiblingTerm(
          isPaternal ? "paternal" : "maternal",
          genderB,
          relativeSeniority,
        );

        const termForB =
          base === "Người thân" ? "Người họ hàng" : `${base} họ`;

        return [
          termForB,
          "Cháu họ",
          `Họ hàng ${isPaternal ? "nội" : "ngoại"}`,
        ];
      }

      // Hơn từ hai thế hệ trở lên: dùng danh xưng thế hệ của B,
      // tránh ghép một danh xưng không tồn tại.
      const ancestorTerm = getDirectAncestorTerm(
        genDiff,
        genderB,
        isPaternal,
      );

      return [
        `${ancestorTerm} họ`,
        getDirectDescendantTerm(genDiff),
        `Họ hàng ${isPaternal ? "nội" : "ngoại"}`,
      ];
    }

    // A thấp hơn B: đảo chiều và giữ đúng danh xưng.
    const [bCallsA, aCallsB, desc] = resolveBloodTerms(
      depthB,
      depthA,
      personB,
      personA,
      pathB,
      pathA,
    );

    return [aCallsB, bCallsA, desc];
  }

  return [
    "Người trong họ",
    "Người trong họ",
    "Quan hệ họ hàng",
  ];
}

// ── Data Processing ──────────────────────────────────────────────────────────

function getAncestryData(
  id: string,
  parentMap: Map<string, string[]>,
  personsMap: Map<string, PersonNode>,
) {
  const depths = new Map<string, { depth: number; path: PersonNode[] }>();
  const queue: { id: string; depth: number; path: PersonNode[] }[] = [
    { id, depth: 0, path: [] },
  ];

  while (queue.length > 0) {
    const { id: currentId, depth, path } = queue.shift()!;
    if (!depths.has(currentId)) {
      depths.set(currentId, { depth, path });

      const currentNode = personsMap.get(currentId);
      if (!currentNode) continue;

      const parents = parentMap.get(currentId) ?? [];
      for (const pId of parents) {
        const pNode = personsMap.get(pId);
        if (pNode) {
          // Lưu con đường: từ người gốc lên, path chứa các nút trung gian
          queue.push({
            id: pId,
            depth: depth + 1,
            path: [...path, currentNode],
          });
        }
      }
    }
  }
  return depths;
}

function findBloodKinship(
  personA: PersonNode,
  personB: PersonNode,
  personsMap: Map<string, PersonNode>,
  parentMap: Map<string, string[]>,
): KinshipResult | null {
  const ancA = getAncestryData(personA.id, parentMap, personsMap);
  const ancB = getAncestryData(personB.id, parentMap, personsMap);

  let lcaId: string | null = null;
  let minDistance = Infinity;

  for (const [id, dataA] of ancA) {
    if (ancB.has(id)) {
      const dist = dataA.depth + ancB.get(id)!.depth;
      if (dist < minDistance) {
        minDistance = dist;
        lcaId = id;
      }
    }
  }

  if (!lcaId) return null;

  const dataA = ancA.get(lcaId)!;
  const dataB = ancB.get(lcaId)!;

  const [aCallsB, bCallsA, description] = resolveBloodTerms(
    dataA.depth,
    dataB.depth,
    personA,
    personB,
    dataA.path,
    dataB.path,
  );

  const lcaName = personsMap.get(lcaId)?.full_name ?? "Tổ tiên chung";
  const pathParts: string[] = [];
  pathParts.push(`${personA.full_name} cách ${lcaName} ${dataA.depth} đời.`);
  pathParts.push(`${personB.full_name} cách ${lcaName} ${dataB.depth} đời.`);

  return {
    aCallsB,
    bCallsA,
    description: `${description} (Tổ tiên chung: ${lcaName})`,
    distance: minDistance,
    pathLabels: pathParts,
  };
}


function getSpouseSuffix(spouse: PersonNode): " vợ" | " chồng" {
  return spouse.gender === "female" ? " vợ" : " chồng";
}

function addSpouseSuffix(term: string, spouse: PersonNode): string {
  const suffix = getSpouseSuffix(spouse);

  if (term === "Bố" || term === "Mẹ" || term.startsWith("Ông") ||
      term.startsWith("Bà") || term.startsWith("Cụ") || term.startsWith("Kỵ")) {
    return `${term}${suffix}`;
  }

  if (term === "Con") return `Con${suffix}`;
  if (term === "Cháu") return `Cháu${suffix}`;
  if (term === "Chắt") return `Chắt${suffix}`;
  if (term === "Chút") return `Chút${suffix}`;
  if (term === "Chít") return `Chít${suffix}`;

  if (term === "Anh trai" || term === "Anh họ") return `Anh${suffix}`;
  if (term === "Chị gái" || term === "Chị họ") return `Chị${suffix}`;
  if (term === "Em trai" || term === "Em gái" || term === "Em họ") return `Em${suffix}`;

  if (["Bác", "Chú", "Cô", "Cậu", "Dì", "Bác họ", "Chú họ", "Cô họ", "Cậu họ", "Dì họ"].includes(term)) {
    return term.replace(" họ", "") + suffix;
  }

  return term;
}

/**
 * Khi một người là vợ/chồng của người trong họ, người thân của người đó
 * gọi người dâu/rể theo vai của người thân trong gia đình.
 */
function getInLawTermForSpouse(
  bloodTerm: string,
  person: PersonNode,
): string {
  const isMale = person.gender === "male";
  const suffix = isMale ? "rể" : "dâu";

  if (bloodTerm === "Con") return `Con ${suffix}`;
  if (bloodTerm === "Cháu") return `Cháu ${suffix}`;
  if (bloodTerm === "Chắt") return `Chắt ${suffix}`;
  if (bloodTerm === "Chút") return `Chút ${suffix}`;
  if (bloodTerm === "Chít") return `Chít ${suffix}`;

  if (
    bloodTerm.includes("Anh") ||
    bloodTerm.includes("Chị")
  ) {
    return isMale ? "Anh rể" : "Chị dâu";
  }

  if (bloodTerm.includes("Em")) {
    return isMale ? "Em rể" : "Em dâu";
  }

  // Bác/Chú/Cô/Cậu/Dì hoặc các bậc trên:
  // người đó đang gọi spouse là cháu/chắt..., nên gọi người dâu/rể
  // theo đúng bậc đó, không được đổi Chú thành Cô hoặc Cậu thành Dì.
  if (
    bloodTerm.includes("Bác") ||
    bloodTerm.includes("Chú") ||
    bloodTerm.includes("Cô") ||
    bloodTerm.includes("Cậu") ||
    bloodTerm.includes("Dì") ||
    bloodTerm.includes("Ông") ||
    bloodTerm.includes("Bà") ||
    bloodTerm.includes("Cụ") ||
    bloodTerm.includes("Kỵ") ||
    bloodTerm.includes("Tổ tiên")
  ) {
    return `Cháu ${suffix}`;
  }

  return isMale ? "Rể" : "Dâu";
}

// ── Main Entry Point ──────────────────────────────────────────────────────────

export function computeKinship(
  personA: PersonNode,
  personB: PersonNode,
  persons: PersonNode[],
  relationships: RelEdge[],
): KinshipResult | null {
  if (personA.id === personB.id) return null;

  const personsMap = new Map(persons.map((p) => [p.id, p]));
  const parentMap = new Map<string, string[]>();
  const spouseMap = new Map<string, string[]>();

  for (const r of relationships) {
    if (r.type === "biological_child" || r.type === "adopted_child") {
      const p = parentMap.get(r.person_b) ?? [];
      p.push(r.person_a);
      parentMap.set(r.person_b, p);
    } else if (r.type === "marriage") {
      const sA = spouseMap.get(r.person_a) ?? [];
      sA.push(r.person_b);
      spouseMap.set(r.person_a, sA);
      const sB = spouseMap.get(r.person_b) ?? [];
      sB.push(r.person_a);
      spouseMap.set(r.person_b, sB);
    }
  }

  // 0. Kiểm tra quan hệ hôn nhân trực tiếp
  const spousesA = spouseMap.get(personA.id) ?? [];
  if (spousesA.includes(personB.id)) {
    return {
      aCallsB: personB.gender === "female" ? "Vợ" : "Chồng",
      bCallsA: personA.gender === "female" ? "Vợ" : "Chồng",
      description: "Quan hệ Hôn nhân",
      distance: 0,
      pathLabels: [`${personA.full_name} và ${personB.full_name} là vợ chồng.`],
    };
  }

  // 1. Kiểm tra quan hệ huyết thống
  const blood = findBloodKinship(personA, personB, personsMap, parentMap);
  if (blood) return blood;

  // 2. Quan hệ thông qua hôn nhân của A.
  // A là vợ/chồng của spouseA; B là người trong họ của spouseA.
  for (const sId of spousesA) {
    if (sId === personB.id) continue;

    const spouseA = personsMap.get(sId);
    if (!spouseA) continue;

    const res = findBloodKinship(spouseA, personB, personsMap, parentMap);
    if (!res) continue;

    const aCallsB = addSpouseSuffix(res.aCallsB, spouseA);
    const bCallsA = getInLawTermForSpouse(res.bCallsA, personA);

    return {
      ...res,
      aCallsB,
      bCallsA,
      description: `Thông qua hôn nhân của ${spouseA.full_name}`,
      pathLabels: [
        `${personA.full_name} là vợ/chồng của ${spouseA.full_name}`,
        ...res.pathLabels,
      ],
    };
  }

  // 3. Quan hệ thông qua hôn nhân của B.
  // A là người trong họ của spouseB; B là vợ/chồng của spouseB.
  const spousesB = spouseMap.get(personB.id) ?? [];

  for (const sId of spousesB) {
    const spouseB = personsMap.get(sId);
    if (!spouseB) continue;

    const res = findBloodKinship(personA, spouseB, personsMap, parentMap);
    if (!res) continue;

    const aCallsB = getInLawTermForSpouse(res.aCallsB, personB);
    const bCallsA = addSpouseSuffix(res.bCallsA, spouseB);

    return {
      ...res,
      aCallsB,
      bCallsA,
      description: `Thông qua hôn nhân của ${spouseB.full_name}`,
      pathLabels: [
        ...res.pathLabels,
        `${personB.full_name} là vợ/chồng của ${spouseB.full_name}`,
      ],
    };
  }

  // 4. Quan hệ thông qua cả hôn nhân của A và B.
  for (const sIdA of spousesA) {
    const spouseA = personsMap.get(sIdA);
    if (!spouseA) continue;

    for (const sIdB of spousesB) {
      if (sIdA === sIdB) continue;

      const spouseB = personsMap.get(sIdB);
      if (!spouseB) continue;

      const res = findBloodKinship(spouseA, spouseB, personsMap, parentMap);
      if (!res) continue;

      // Hai người là vợ/chồng của hai anh/chị/em ruột.
      if (res.description.includes("Anh chị em ruột")) {
        if (
          personA.gender === "male" &&
          personB.gender === "male" &&
          spouseA.gender === "female" &&
          spouseB.gender === "female"
        ) {
          return {
            ...res,
            aCallsB: "Anh em cột chèo",
            bCallsA: "Anh em cột chèo",
            description: "Anh em cột chèo",
          };
        }

        if (
          personA.gender === "female" &&
          personB.gender === "female" &&
          spouseA.gender === "male" &&
          spouseB.gender === "male"
        ) {
          return {
            ...res,
            aCallsB: "Chị em dâu",
            bCallsA: "Chị em dâu",
            description: "Chị em dâu",
          };
        }
      }

      return {
        ...res,
        aCallsB: `Vợ/chồng của ${res.aCallsB}`,
        bCallsA: `Vợ/chồng của ${res.bCallsA}`,
        description: `Thông qua hôn nhân của cả ${spouseA.full_name} và ${spouseB.full_name}`,
        pathLabels: [
          `${personA.full_name} là vợ/chồng của ${spouseA.full_name}`,
          ...res.pathLabels,
          `${personB.full_name} là vợ/chồng của ${spouseB.full_name}`,
        ],
      };
    }
  }

  return {
    aCallsB: "Chưa xác định",
    bCallsA: "Chưa xác định",
    description: "Không tìm thấy quan hệ trong phạm vi dữ liệu",
    distance: -1,
    pathLabels: [],
  };
}
