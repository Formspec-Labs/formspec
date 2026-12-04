//! AUTO-GENERATED from specs/lint-codes.json — DO NOT EDIT.
//! Regenerate: `npm run docs:generate` or `node scripts/generate-lint-codes.mjs`.

use std::fmt;
use std::str::FromStr;

use serde::{Deserialize, Deserializer, Serialize, Serializer};

/// Canonical lint diagnostic code (registry-driven).
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash)]
pub enum LintCode {
    /// Registry code `E100`.
    E100,
    /// Registry code `E101`.
    E101,
    /// Registry code `E200`.
    E200,
    /// Registry code `E201`.
    E201,
    /// Registry code `E202`.
    E202,
    /// Registry code `E300`.
    E300,
    /// Registry code `E301`.
    E301,
    /// Registry code `E302`.
    E302,
    /// Registry code `E303`.
    E303,
    /// Registry code `E304`.
    E304,
    /// Registry code `E305`.
    E305,
    /// Registry code `E306`.
    E306,
    /// Registry code `E307`.
    E307,
    /// Registry code `E308`.
    E308,
    /// Registry code `E309`.
    E309,
    /// Registry code `E311`.
    E311,
    /// Registry code `E312`.
    E312,
    /// Registry code `E313`.
    E313,
    /// Registry code `E314`.
    E314,
    /// Registry code `E315`.
    E315,
    /// Registry code `E316`.
    E316,
    /// Registry code `E317`.
    E317,
    /// Registry code `E318`.
    E318,
    /// Registry code `W300`.
    W300,
    /// Registry code `E400`.
    E400,
    /// Registry code `E401`.
    E401,
    /// Registry code `E402`.
    E402,
    /// Registry code `E403`.
    E403,
    /// Registry code `E404`.
    E404,
    /// Registry code `E405`.
    E405,
    /// Registry code `W405`.
    W405,
    /// Registry code `W406`.
    W406,
    /// Registry code `E406`.
    E406,
    /// Registry code `E407`.
    E407,
    /// Registry code `E408`.
    E408,
    /// Registry code `E500`.
    E500,
    /// Registry code `E600`.
    E600,
    /// Registry code `E601`.
    E601,
    /// Registry code `E602`.
    E602,
    /// Registry code `E603`.
    E603,
    /// Registry code `E604`.
    E604,
    /// Registry code `E605`.
    E605,
    /// Registry code `E608`.
    E608,
    /// Registry code `E609`.
    E609,
    /// Registry code `E613`.
    E613,
    /// Registry code `E606`.
    E606,
    /// Registry code `E607`.
    E607,
    /// Registry code `E610`.
    E610,
    /// Registry code `E611`.
    E611,
    /// Registry code `E612`.
    E612,
    /// Registry code `W700`.
    W700,
    /// Registry code `W701`.
    W701,
    /// Registry code `W702`.
    W702,
    /// Registry code `W703`.
    W703,
    /// Registry code `W704`.
    W704,
    /// Registry code `W705`.
    W705,
    /// Registry code `W706`.
    W706,
    /// Registry code `W707`.
    W707,
    /// Registry code `W708`.
    W708,
    /// Registry code `W709`.
    W709,
    /// Registry code `W710`.
    W710,
    /// Registry code `E710`.
    E710,
    /// Registry code `W711`.
    W711,
    /// Registry code `W712`.
    W712,
    /// Registry code `W714`.
    W714,
    /// Registry code `E800`.
    E800,
    /// Registry code `E801`.
    E801,
    /// Registry code `E802`.
    E802,
    /// Registry code `E803`.
    E803,
    /// Registry code `E804`.
    E804,
    /// Registry code `E805`.
    E805,
    /// Registry code `E806`.
    E806,
    /// Registry code `E807`.
    E807,
    /// Registry code `W805`.
    W805,
    /// Registry code `W806`.
    W806,
    /// Registry code `W807`.
    W807,
    /// Registry code `W800`.
    W800,
    /// Registry code `W801`.
    W801,
    /// Registry code `W802`.
    W802,
    /// Registry code `W803`.
    W803,
    /// Registry code `W804`.
    W804,
    /// Registry code `E900`.
    E900,
    /// Registry code `E901`.
    E901,
    /// Registry code `E902`.
    E902,
    /// Registry code `E1100`.
    E1100,
    /// Registry code `E1101`.
    E1101,
    /// Registry code `E1102`.
    E1102,
    /// Registry code `E1103`.
    E1103,
    /// Registry code `E1104`.
    E1104,
    /// Registry code `E1105`.
    E1105,
    /// Registry code `E1106`.
    E1106,
    /// Registry code `W1100`.
    W1100,
    /// Registry code `W1101`.
    W1101,
    /// Registry code `E1110`.
    E1110,
    /// Registry code `E1111`.
    E1111,
    /// Registry code `E1112`.
    E1112,
    /// Registry code `E1113`.
    E1113,
    /// Registry code `W1110`.
    W1110,
    /// Registry code `E1200`.
    E1200,
    /// Registry code `E1201`.
    E1201,
    /// Registry code `E1202`.
    E1202,
    /// Registry code `W1200`.
    W1200,
    /// Registry code `W1201`.
    W1201,
    /// Registry code `W1202`.
    W1202,
    /// Registry code `W1203`.
    W1203,
    /// Registry code `W1204`.
    W1204,
    /// Registry code `W1205`.
    W1205,
    /// Registry code `W1206`.
    W1206,
    /// Registry code `W1207`.
    W1207,
    /// Registry code `W1208`.
    W1208,
    /// Registry code `W1209`.
    W1209,
    /// Registry code `W1210`.
    W1210,
    /// Registry code `W1211`.
    W1211,
    /// Registry code `W1212`.
    W1212,
    /// Registry code `W1213`.
    W1213,
    /// Registry code `E1300`.
    E1300,
    /// Registry code `E1301`.
    E1301,
    /// Registry code `E1302`.
    E1302,
    /// Registry code `E1303`.
    E1303,
    /// Registry code `E1304`.
    E1304,
    /// Registry code `E1305`.
    E1305,
    /// Registry code `W1300`.
    W1300,
    /// Registry code `W1301`.
    W1301,
    /// Registry code `E1310`.
    E1310,
    /// Registry code `W1310`.
    W1310,
    /// Registry code `W1311`.
    W1311,
    /// Registry code `E1400`.
    E1400,
    /// Registry code `W1400`.
    W1400,
    /// Registry code `E1401`.
    E1401,
    /// Registry code `E1402`.
    E1402,
    /// Registry code `E1403`.
    E1403,
    /// Registry code `E1404`.
    E1404,
    /// Registry code `E1405`.
    E1405,
    /// Registry code `E1406`.
    E1406,
    /// Registry code `E1407`.
    E1407,
    /// Registry code `E1410`.
    E1410,
    /// Registry code `E1411`.
    E1411,
    /// Registry code `W1401`.
    W1401,
    /// Registry code `E1500`.
    E1500,
    /// Registry code `E1501`.
    E1501,
    /// Registry code `E1502`.
    E1502,
    /// Registry code `E1503`.
    E1503,
    /// Registry code `E1504`.
    E1504,
    /// Registry code `E1505`.
    E1505,
    /// Registry code `E1506`.
    E1506,
    /// Registry code `E1507`.
    E1507,
    /// Registry code `E1508`.
    E1508,
    /// Registry code `W1500`.
    W1500,
    /// Registry code `W1600`.
    W1600,
    /// Registry code `E1700`.
    E1700,
    /// Registry code `W1700`.
    W1700,
    /// Registry code `W1701`.
    W1701,
    /// Registry code `W1702`.
    W1702,
    /// Registry code `W1703`.
    W1703,
    /// Registry code `E1800`.
    E1800,
    /// Registry code `W1800`.
    W1800,
    /// Registry code `E1801`.
    E1801,
    /// Registry code `E1802`.
    E1802,
    /// Registry code `E1803`.
    E1803,
    /// Registry code `E1804`.
    E1804,
    /// Registry code `E1805`.
    E1805,
    /// Registry code `W1802`.
    W1802,
    /// Registry code `E903`.
    E903,
    /// Registry code `E904`.
    E904,
    /// Registry code `E905`.
    E905,
    /// Registry code `E906`.
    E906,
    /// Registry code `W900`.
    W900,
    /// Registry code `W901`.
    W901,
    /// Registry code `W902`.
    W902,
    /// Registry code `E1900`.
    E1900,
    /// Registry code `E1901`.
    E1901,
    /// Registry code `E1902`.
    E1902,
    /// Registry code `E1903`.
    E1903,
    /// Registry code `W1900`.
    W1900,
    /// Registry code `W1901`.
    W1901,
    /// Registry code `W1902`.
    W1902,
    /// Registry code `W1903`.
    W1903,
    /// Registry code `W1904`.
    W1904,
    /// Registry code `E1904`.
    E1904,
    /// Registry code `W1905`.
    W1905,
}

impl LintCode {
    /// JSON / diagnostic wire string (e.g. `"E300"`).
    pub const fn as_wire_str(self) -> &'static str {
        match self {
            LintCode::E100 => "E100",
            LintCode::E101 => "E101",
            LintCode::E200 => "E200",
            LintCode::E201 => "E201",
            LintCode::E202 => "E202",
            LintCode::E300 => "E300",
            LintCode::E301 => "E301",
            LintCode::E302 => "E302",
            LintCode::E303 => "E303",
            LintCode::E304 => "E304",
            LintCode::E305 => "E305",
            LintCode::E306 => "E306",
            LintCode::E307 => "E307",
            LintCode::E308 => "E308",
            LintCode::E309 => "E309",
            LintCode::E311 => "E311",
            LintCode::E312 => "E312",
            LintCode::E313 => "E313",
            LintCode::E314 => "E314",
            LintCode::E315 => "E315",
            LintCode::E316 => "E316",
            LintCode::E317 => "E317",
            LintCode::E318 => "E318",
            LintCode::W300 => "W300",
            LintCode::E400 => "E400",
            LintCode::E401 => "E401",
            LintCode::E402 => "E402",
            LintCode::E403 => "E403",
            LintCode::E404 => "E404",
            LintCode::E405 => "E405",
            LintCode::W405 => "W405",
            LintCode::W406 => "W406",
            LintCode::E406 => "E406",
            LintCode::E407 => "E407",
            LintCode::E408 => "E408",
            LintCode::E500 => "E500",
            LintCode::E600 => "E600",
            LintCode::E601 => "E601",
            LintCode::E602 => "E602",
            LintCode::E603 => "E603",
            LintCode::E604 => "E604",
            LintCode::E605 => "E605",
            LintCode::E608 => "E608",
            LintCode::E609 => "E609",
            LintCode::E613 => "E613",
            LintCode::E606 => "E606",
            LintCode::E607 => "E607",
            LintCode::E610 => "E610",
            LintCode::E611 => "E611",
            LintCode::E612 => "E612",
            LintCode::W700 => "W700",
            LintCode::W701 => "W701",
            LintCode::W702 => "W702",
            LintCode::W703 => "W703",
            LintCode::W704 => "W704",
            LintCode::W705 => "W705",
            LintCode::W706 => "W706",
            LintCode::W707 => "W707",
            LintCode::W708 => "W708",
            LintCode::W709 => "W709",
            LintCode::W710 => "W710",
            LintCode::E710 => "E710",
            LintCode::W711 => "W711",
            LintCode::W712 => "W712",
            LintCode::W714 => "W714",
            LintCode::E800 => "E800",
            LintCode::E801 => "E801",
            LintCode::E802 => "E802",
            LintCode::E803 => "E803",
            LintCode::E804 => "E804",
            LintCode::E805 => "E805",
            LintCode::E806 => "E806",
            LintCode::E807 => "E807",
            LintCode::W805 => "W805",
            LintCode::W806 => "W806",
            LintCode::W807 => "W807",
            LintCode::W800 => "W800",
            LintCode::W801 => "W801",
            LintCode::W802 => "W802",
            LintCode::W803 => "W803",
            LintCode::W804 => "W804",
            LintCode::E900 => "E900",
            LintCode::E901 => "E901",
            LintCode::E902 => "E902",
            LintCode::E1100 => "E1100",
            LintCode::E1101 => "E1101",
            LintCode::E1102 => "E1102",
            LintCode::E1103 => "E1103",
            LintCode::E1104 => "E1104",
            LintCode::E1105 => "E1105",
            LintCode::E1106 => "E1106",
            LintCode::W1100 => "W1100",
            LintCode::W1101 => "W1101",
            LintCode::E1110 => "E1110",
            LintCode::E1111 => "E1111",
            LintCode::E1112 => "E1112",
            LintCode::E1113 => "E1113",
            LintCode::W1110 => "W1110",
            LintCode::E1200 => "E1200",
            LintCode::E1201 => "E1201",
            LintCode::E1202 => "E1202",
            LintCode::W1200 => "W1200",
            LintCode::W1201 => "W1201",
            LintCode::W1202 => "W1202",
            LintCode::W1203 => "W1203",
            LintCode::W1204 => "W1204",
            LintCode::W1205 => "W1205",
            LintCode::W1206 => "W1206",
            LintCode::W1207 => "W1207",
            LintCode::W1208 => "W1208",
            LintCode::W1209 => "W1209",
            LintCode::W1210 => "W1210",
            LintCode::W1211 => "W1211",
            LintCode::W1212 => "W1212",
            LintCode::W1213 => "W1213",
            LintCode::E1300 => "E1300",
            LintCode::E1301 => "E1301",
            LintCode::E1302 => "E1302",
            LintCode::E1303 => "E1303",
            LintCode::E1304 => "E1304",
            LintCode::E1305 => "E1305",
            LintCode::W1300 => "W1300",
            LintCode::W1301 => "W1301",
            LintCode::E1310 => "E1310",
            LintCode::W1310 => "W1310",
            LintCode::W1311 => "W1311",
            LintCode::E1400 => "E1400",
            LintCode::W1400 => "W1400",
            LintCode::E1401 => "E1401",
            LintCode::E1402 => "E1402",
            LintCode::E1403 => "E1403",
            LintCode::E1404 => "E1404",
            LintCode::E1405 => "E1405",
            LintCode::E1406 => "E1406",
            LintCode::E1407 => "E1407",
            LintCode::E1410 => "E1410",
            LintCode::E1411 => "E1411",
            LintCode::W1401 => "W1401",
            LintCode::E1500 => "E1500",
            LintCode::E1501 => "E1501",
            LintCode::E1502 => "E1502",
            LintCode::E1503 => "E1503",
            LintCode::E1504 => "E1504",
            LintCode::E1505 => "E1505",
            LintCode::E1506 => "E1506",
            LintCode::E1507 => "E1507",
            LintCode::E1508 => "E1508",
            LintCode::W1500 => "W1500",
            LintCode::W1600 => "W1600",
            LintCode::E1700 => "E1700",
            LintCode::W1700 => "W1700",
            LintCode::W1701 => "W1701",
            LintCode::W1702 => "W1702",
            LintCode::W1703 => "W1703",
            LintCode::E1800 => "E1800",
            LintCode::W1800 => "W1800",
            LintCode::E1801 => "E1801",
            LintCode::E1802 => "E1802",
            LintCode::E1803 => "E1803",
            LintCode::E1804 => "E1804",
            LintCode::E1805 => "E1805",
            LintCode::W1802 => "W1802",
            LintCode::E903 => "E903",
            LintCode::E904 => "E904",
            LintCode::E905 => "E905",
            LintCode::E906 => "E906",
            LintCode::W900 => "W900",
            LintCode::W901 => "W901",
            LintCode::W902 => "W902",
            LintCode::E1900 => "E1900",
            LintCode::E1901 => "E1901",
            LintCode::E1902 => "E1902",
            LintCode::E1903 => "E1903",
            LintCode::W1900 => "W1900",
            LintCode::W1901 => "W1901",
            LintCode::W1902 => "W1902",
            LintCode::W1903 => "W1903",
            LintCode::W1904 => "W1904",
            LintCode::E1904 => "E1904",
            LintCode::W1905 => "W1905",
        }
    }

    /// Lint pass number from the registry.
    pub const fn pass(self) -> u8 {
        match self {
            LintCode::E100 => 1,
            LintCode::E101 => 1,
            LintCode::E200 => 2,
            LintCode::E201 => 2,
            LintCode::E202 => 2,
            LintCode::E300 => 3,
            LintCode::E301 => 3,
            LintCode::E302 => 3,
            LintCode::E303 => 3,
            LintCode::E304 => 3,
            LintCode::E305 => 1,
            LintCode::E306 => 3,
            LintCode::E307 => 3,
            LintCode::E308 => 1,
            LintCode::E309 => 1,
            LintCode::E311 => 1,
            LintCode::E312 => 1,
            LintCode::E313 => 3,
            LintCode::E314 => 3,
            LintCode::E315 => 3,
            LintCode::E316 => 3,
            LintCode::E317 => 1,
            LintCode::E318 => 3,
            LintCode::W300 => 3,
            LintCode::E400 => 4,
            LintCode::E401 => 4,
            LintCode::E402 => 4,
            LintCode::E403 => 4,
            LintCode::E404 => 4,
            LintCode::E405 => 4,
            LintCode::W405 => 4,
            LintCode::W406 => 4,
            LintCode::E406 => 4,
            LintCode::E407 => 4,
            LintCode::E408 => 4,
            LintCode::E500 => 5,
            LintCode::E600 => 3,
            LintCode::E601 => 3,
            LintCode::E602 => 3,
            LintCode::E603 => 3,
            LintCode::E604 => 3,
            LintCode::E605 => 3,
            LintCode::E608 => 3,
            LintCode::E609 => 3,
            LintCode::E613 => 3,
            LintCode::E606 => 8,
            LintCode::E607 => 8,
            LintCode::E610 => 8,
            LintCode::E611 => 8,
            LintCode::E612 => 8,
            LintCode::W700 => 6,
            LintCode::W701 => 6,
            LintCode::W702 => 6,
            LintCode::W703 => 6,
            LintCode::W704 => 6,
            LintCode::W705 => 6,
            LintCode::W706 => 6,
            LintCode::W707 => 6,
            LintCode::W708 => 6,
            LintCode::W709 => 6,
            LintCode::W710 => 6,
            LintCode::E710 => 6,
            LintCode::W711 => 6,
            LintCode::W712 => 6,
            LintCode::W714 => 6,
            LintCode::E800 => 7,
            LintCode::E801 => 7,
            LintCode::E802 => 7,
            LintCode::E803 => 7,
            LintCode::E804 => 7,
            LintCode::E805 => 7,
            LintCode::E806 => 7,
            LintCode::E807 => 7,
            LintCode::W805 => 7,
            LintCode::W806 => 7,
            LintCode::W807 => 7,
            LintCode::W800 => 7,
            LintCode::W801 => 7,
            LintCode::W802 => 7,
            LintCode::W803 => 7,
            LintCode::W804 => 7,
            LintCode::E900 => 8,
            LintCode::E901 => 8,
            LintCode::E902 => 8,
            LintCode::E1100 => 9,
            LintCode::E1101 => 9,
            LintCode::E1102 => 9,
            LintCode::E1103 => 9,
            LintCode::E1104 => 9,
            LintCode::E1105 => 9,
            LintCode::E1106 => 9,
            LintCode::W1100 => 9,
            LintCode::W1101 => 9,
            LintCode::E1110 => 9,
            LintCode::E1111 => 9,
            LintCode::E1112 => 9,
            LintCode::E1113 => 9,
            LintCode::W1110 => 9,
            LintCode::E1200 => 9,
            LintCode::E1201 => 9,
            LintCode::E1202 => 9,
            LintCode::W1200 => 9,
            LintCode::W1201 => 9,
            LintCode::W1202 => 9,
            LintCode::W1203 => 9,
            LintCode::W1204 => 9,
            LintCode::W1205 => 9,
            LintCode::W1206 => 9,
            LintCode::W1207 => 9,
            LintCode::W1208 => 9,
            LintCode::W1209 => 9,
            LintCode::W1210 => 9,
            LintCode::W1211 => 9,
            LintCode::W1212 => 9,
            LintCode::W1213 => 9,
            LintCode::E1300 => 9,
            LintCode::E1301 => 9,
            LintCode::E1302 => 9,
            LintCode::E1303 => 9,
            LintCode::E1304 => 9,
            LintCode::E1305 => 9,
            LintCode::W1300 => 9,
            LintCode::W1301 => 9,
            LintCode::E1310 => 9,
            LintCode::W1310 => 9,
            LintCode::W1311 => 9,
            LintCode::E1400 => 9,
            LintCode::W1400 => 9,
            LintCode::E1401 => 9,
            LintCode::E1402 => 9,
            LintCode::E1403 => 9,
            LintCode::E1404 => 9,
            LintCode::E1405 => 9,
            LintCode::E1406 => 9,
            LintCode::E1407 => 9,
            LintCode::E1410 => 9,
            LintCode::E1411 => 9,
            LintCode::W1401 => 9,
            LintCode::E1500 => 9,
            LintCode::E1501 => 9,
            LintCode::E1502 => 9,
            LintCode::E1503 => 9,
            LintCode::E1504 => 9,
            LintCode::E1505 => 9,
            LintCode::E1506 => 9,
            LintCode::E1507 => 9,
            LintCode::E1508 => 9,
            LintCode::W1500 => 9,
            LintCode::W1600 => 9,
            LintCode::E1700 => 9,
            LintCode::W1700 => 9,
            LintCode::W1701 => 9,
            LintCode::W1702 => 9,
            LintCode::W1703 => 9,
            LintCode::E1800 => 9,
            LintCode::W1800 => 9,
            LintCode::E1801 => 9,
            LintCode::E1802 => 9,
            LintCode::E1803 => 9,
            LintCode::E1804 => 9,
            LintCode::E1805 => 9,
            LintCode::W1802 => 9,
            LintCode::E903 => 8,
            LintCode::E904 => 8,
            LintCode::E905 => 8,
            LintCode::E906 => 8,
            LintCode::W900 => 10,
            LintCode::W901 => 10,
            LintCode::W902 => 10,
            LintCode::E1900 => 10,
            LintCode::E1901 => 10,
            LintCode::E1902 => 10,
            LintCode::E1903 => 10,
            LintCode::W1900 => 10,
            LintCode::W1901 => 10,
            LintCode::W1902 => 10,
            LintCode::W1903 => 10,
            LintCode::W1904 => 10,
            LintCode::E1904 => 10,
            LintCode::W1905 => 10,
        }
    }

    /// Parse a wire code; returns `None` for unknown values.
    pub fn parse_wire(s: &str) -> Option<Self> {
        match s {
            "E100" => Some(LintCode::E100),
            "E101" => Some(LintCode::E101),
            "E200" => Some(LintCode::E200),
            "E201" => Some(LintCode::E201),
            "E202" => Some(LintCode::E202),
            "E300" => Some(LintCode::E300),
            "E301" => Some(LintCode::E301),
            "E302" => Some(LintCode::E302),
            "E303" => Some(LintCode::E303),
            "E304" => Some(LintCode::E304),
            "E305" => Some(LintCode::E305),
            "E306" => Some(LintCode::E306),
            "E307" => Some(LintCode::E307),
            "E308" => Some(LintCode::E308),
            "E309" => Some(LintCode::E309),
            "E311" => Some(LintCode::E311),
            "E312" => Some(LintCode::E312),
            "E313" => Some(LintCode::E313),
            "E314" => Some(LintCode::E314),
            "E315" => Some(LintCode::E315),
            "E316" => Some(LintCode::E316),
            "E317" => Some(LintCode::E317),
            "E318" => Some(LintCode::E318),
            "W300" => Some(LintCode::W300),
            "E400" => Some(LintCode::E400),
            "E401" => Some(LintCode::E401),
            "E402" => Some(LintCode::E402),
            "E403" => Some(LintCode::E403),
            "E404" => Some(LintCode::E404),
            "E405" => Some(LintCode::E405),
            "W405" => Some(LintCode::W405),
            "W406" => Some(LintCode::W406),
            "E406" => Some(LintCode::E406),
            "E407" => Some(LintCode::E407),
            "E408" => Some(LintCode::E408),
            "E500" => Some(LintCode::E500),
            "E600" => Some(LintCode::E600),
            "E601" => Some(LintCode::E601),
            "E602" => Some(LintCode::E602),
            "E603" => Some(LintCode::E603),
            "E604" => Some(LintCode::E604),
            "E605" => Some(LintCode::E605),
            "E608" => Some(LintCode::E608),
            "E609" => Some(LintCode::E609),
            "E613" => Some(LintCode::E613),
            "E606" => Some(LintCode::E606),
            "E607" => Some(LintCode::E607),
            "E610" => Some(LintCode::E610),
            "E611" => Some(LintCode::E611),
            "E612" => Some(LintCode::E612),
            "W700" => Some(LintCode::W700),
            "W701" => Some(LintCode::W701),
            "W702" => Some(LintCode::W702),
            "W703" => Some(LintCode::W703),
            "W704" => Some(LintCode::W704),
            "W705" => Some(LintCode::W705),
            "W706" => Some(LintCode::W706),
            "W707" => Some(LintCode::W707),
            "W708" => Some(LintCode::W708),
            "W709" => Some(LintCode::W709),
            "W710" => Some(LintCode::W710),
            "E710" => Some(LintCode::E710),
            "W711" => Some(LintCode::W711),
            "W712" => Some(LintCode::W712),
            "W714" => Some(LintCode::W714),
            "E800" => Some(LintCode::E800),
            "E801" => Some(LintCode::E801),
            "E802" => Some(LintCode::E802),
            "E803" => Some(LintCode::E803),
            "E804" => Some(LintCode::E804),
            "E805" => Some(LintCode::E805),
            "E806" => Some(LintCode::E806),
            "E807" => Some(LintCode::E807),
            "W805" => Some(LintCode::W805),
            "W806" => Some(LintCode::W806),
            "W807" => Some(LintCode::W807),
            "W800" => Some(LintCode::W800),
            "W801" => Some(LintCode::W801),
            "W802" => Some(LintCode::W802),
            "W803" => Some(LintCode::W803),
            "W804" => Some(LintCode::W804),
            "E900" => Some(LintCode::E900),
            "E901" => Some(LintCode::E901),
            "E902" => Some(LintCode::E902),
            "E1100" => Some(LintCode::E1100),
            "E1101" => Some(LintCode::E1101),
            "E1102" => Some(LintCode::E1102),
            "E1103" => Some(LintCode::E1103),
            "E1104" => Some(LintCode::E1104),
            "E1105" => Some(LintCode::E1105),
            "E1106" => Some(LintCode::E1106),
            "W1100" => Some(LintCode::W1100),
            "W1101" => Some(LintCode::W1101),
            "E1110" => Some(LintCode::E1110),
            "E1111" => Some(LintCode::E1111),
            "E1112" => Some(LintCode::E1112),
            "E1113" => Some(LintCode::E1113),
            "W1110" => Some(LintCode::W1110),
            "E1200" => Some(LintCode::E1200),
            "E1201" => Some(LintCode::E1201),
            "E1202" => Some(LintCode::E1202),
            "W1200" => Some(LintCode::W1200),
            "W1201" => Some(LintCode::W1201),
            "W1202" => Some(LintCode::W1202),
            "W1203" => Some(LintCode::W1203),
            "W1204" => Some(LintCode::W1204),
            "W1205" => Some(LintCode::W1205),
            "W1206" => Some(LintCode::W1206),
            "W1207" => Some(LintCode::W1207),
            "W1208" => Some(LintCode::W1208),
            "W1209" => Some(LintCode::W1209),
            "W1210" => Some(LintCode::W1210),
            "W1211" => Some(LintCode::W1211),
            "W1212" => Some(LintCode::W1212),
            "W1213" => Some(LintCode::W1213),
            "E1300" => Some(LintCode::E1300),
            "E1301" => Some(LintCode::E1301),
            "E1302" => Some(LintCode::E1302),
            "E1303" => Some(LintCode::E1303),
            "E1304" => Some(LintCode::E1304),
            "E1305" => Some(LintCode::E1305),
            "W1300" => Some(LintCode::W1300),
            "W1301" => Some(LintCode::W1301),
            "E1310" => Some(LintCode::E1310),
            "W1310" => Some(LintCode::W1310),
            "W1311" => Some(LintCode::W1311),
            "E1400" => Some(LintCode::E1400),
            "W1400" => Some(LintCode::W1400),
            "E1401" => Some(LintCode::E1401),
            "E1402" => Some(LintCode::E1402),
            "E1403" => Some(LintCode::E1403),
            "E1404" => Some(LintCode::E1404),
            "E1405" => Some(LintCode::E1405),
            "E1406" => Some(LintCode::E1406),
            "E1407" => Some(LintCode::E1407),
            "E1410" => Some(LintCode::E1410),
            "E1411" => Some(LintCode::E1411),
            "W1401" => Some(LintCode::W1401),
            "E1500" => Some(LintCode::E1500),
            "E1501" => Some(LintCode::E1501),
            "E1502" => Some(LintCode::E1502),
            "E1503" => Some(LintCode::E1503),
            "E1504" => Some(LintCode::E1504),
            "E1505" => Some(LintCode::E1505),
            "E1506" => Some(LintCode::E1506),
            "E1507" => Some(LintCode::E1507),
            "E1508" => Some(LintCode::E1508),
            "W1500" => Some(LintCode::W1500),
            "W1600" => Some(LintCode::W1600),
            "E1700" => Some(LintCode::E1700),
            "W1700" => Some(LintCode::W1700),
            "W1701" => Some(LintCode::W1701),
            "W1702" => Some(LintCode::W1702),
            "W1703" => Some(LintCode::W1703),
            "E1800" => Some(LintCode::E1800),
            "W1800" => Some(LintCode::W1800),
            "E1801" => Some(LintCode::E1801),
            "E1802" => Some(LintCode::E1802),
            "E1803" => Some(LintCode::E1803),
            "E1804" => Some(LintCode::E1804),
            "E1805" => Some(LintCode::E1805),
            "W1802" => Some(LintCode::W1802),
            "E903" => Some(LintCode::E903),
            "E904" => Some(LintCode::E904),
            "E905" => Some(LintCode::E905),
            "E906" => Some(LintCode::E906),
            "W900" => Some(LintCode::W900),
            "W901" => Some(LintCode::W901),
            "W902" => Some(LintCode::W902),
            "E1900" => Some(LintCode::E1900),
            "E1901" => Some(LintCode::E1901),
            "E1902" => Some(LintCode::E1902),
            "E1903" => Some(LintCode::E1903),
            "W1900" => Some(LintCode::W1900),
            "W1901" => Some(LintCode::W1901),
            "W1902" => Some(LintCode::W1902),
            "W1903" => Some(LintCode::W1903),
            "W1904" => Some(LintCode::W1904),
            "E1904" => Some(LintCode::E1904),
            "W1905" => Some(LintCode::W1905),
            _ => None,
        }
    }

    /// Every registered code (for registry consistency checks).
    pub const ALL: &'static [Self] = &[
        LintCode::E100,
        LintCode::E101,
        LintCode::E200,
        LintCode::E201,
        LintCode::E202,
        LintCode::E300,
        LintCode::E301,
        LintCode::E302,
        LintCode::E303,
        LintCode::E304,
        LintCode::E305,
        LintCode::E306,
        LintCode::E307,
        LintCode::E308,
        LintCode::E309,
        LintCode::E311,
        LintCode::E312,
        LintCode::E313,
        LintCode::E314,
        LintCode::E315,
        LintCode::E316,
        LintCode::E317,
        LintCode::E318,
        LintCode::W300,
        LintCode::E400,
        LintCode::E401,
        LintCode::E402,
        LintCode::E403,
        LintCode::E404,
        LintCode::E405,
        LintCode::W405,
        LintCode::W406,
        LintCode::E406,
        LintCode::E407,
        LintCode::E408,
        LintCode::E500,
        LintCode::E600,
        LintCode::E601,
        LintCode::E602,
        LintCode::E603,
        LintCode::E604,
        LintCode::E605,
        LintCode::E608,
        LintCode::E609,
        LintCode::E613,
        LintCode::E606,
        LintCode::E607,
        LintCode::E610,
        LintCode::E611,
        LintCode::E612,
        LintCode::W700,
        LintCode::W701,
        LintCode::W702,
        LintCode::W703,
        LintCode::W704,
        LintCode::W705,
        LintCode::W706,
        LintCode::W707,
        LintCode::W708,
        LintCode::W709,
        LintCode::W710,
        LintCode::E710,
        LintCode::W711,
        LintCode::W712,
        LintCode::W714,
        LintCode::E800,
        LintCode::E801,
        LintCode::E802,
        LintCode::E803,
        LintCode::E804,
        LintCode::E805,
        LintCode::E806,
        LintCode::E807,
        LintCode::W805,
        LintCode::W806,
        LintCode::W807,
        LintCode::W800,
        LintCode::W801,
        LintCode::W802,
        LintCode::W803,
        LintCode::W804,
        LintCode::E900,
        LintCode::E901,
        LintCode::E902,
        LintCode::E1100,
        LintCode::E1101,
        LintCode::E1102,
        LintCode::E1103,
        LintCode::E1104,
        LintCode::E1105,
        LintCode::E1106,
        LintCode::W1100,
        LintCode::W1101,
        LintCode::E1110,
        LintCode::E1111,
        LintCode::E1112,
        LintCode::E1113,
        LintCode::W1110,
        LintCode::E1200,
        LintCode::E1201,
        LintCode::E1202,
        LintCode::W1200,
        LintCode::W1201,
        LintCode::W1202,
        LintCode::W1203,
        LintCode::W1204,
        LintCode::W1205,
        LintCode::W1206,
        LintCode::W1207,
        LintCode::W1208,
        LintCode::W1209,
        LintCode::W1210,
        LintCode::W1211,
        LintCode::W1212,
        LintCode::W1213,
        LintCode::E1300,
        LintCode::E1301,
        LintCode::E1302,
        LintCode::E1303,
        LintCode::E1304,
        LintCode::E1305,
        LintCode::W1300,
        LintCode::W1301,
        LintCode::E1310,
        LintCode::W1310,
        LintCode::W1311,
        LintCode::E1400,
        LintCode::W1400,
        LintCode::E1401,
        LintCode::E1402,
        LintCode::E1403,
        LintCode::E1404,
        LintCode::E1405,
        LintCode::E1406,
        LintCode::E1407,
        LintCode::E1410,
        LintCode::E1411,
        LintCode::W1401,
        LintCode::E1500,
        LintCode::E1501,
        LintCode::E1502,
        LintCode::E1503,
        LintCode::E1504,
        LintCode::E1505,
        LintCode::E1506,
        LintCode::E1507,
        LintCode::E1508,
        LintCode::W1500,
        LintCode::W1600,
        LintCode::E1700,
        LintCode::W1700,
        LintCode::W1701,
        LintCode::W1702,
        LintCode::W1703,
        LintCode::E1800,
        LintCode::W1800,
        LintCode::E1801,
        LintCode::E1802,
        LintCode::E1803,
        LintCode::E1804,
        LintCode::E1805,
        LintCode::W1802,
        LintCode::E903,
        LintCode::E904,
        LintCode::E905,
        LintCode::E906,
        LintCode::W900,
        LintCode::W901,
        LintCode::W902,
        LintCode::E1900,
        LintCode::E1901,
        LintCode::E1902,
        LintCode::E1903,
        LintCode::W1900,
        LintCode::W1901,
        LintCode::W1902,
        LintCode::W1903,
        LintCode::W1904,
        LintCode::E1904,
        LintCode::W1905,
    ];
}

impl fmt::Display for LintCode {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        f.write_str(self.as_wire_str())
    }
}

impl Serialize for LintCode {
    fn serialize<S: Serializer>(&self, serializer: S) -> Result<S::Ok, S::Error> {
        serializer.serialize_str(self.as_wire_str())
    }
}

impl<'de> Deserialize<'de> for LintCode {
    fn deserialize<D: Deserializer<'de>>(deserializer: D) -> Result<Self, D::Error> {
        let s = String::deserialize(deserializer)?;
        Self::parse_wire(&s)
            .ok_or_else(|| serde::de::Error::custom(format!("unknown lint code: {s}")))
    }
}

impl FromStr for LintCode {
    type Err = ();

    fn from_str(s: &str) -> Result<Self, Self::Err> {
        Self::parse_wire(s).ok_or(())
    }
}

impl PartialEq<str> for LintCode {
    fn eq(&self, other: &str) -> bool {
        self.as_wire_str() == other
    }
}

impl PartialEq<&str> for LintCode {
    fn eq(&self, other: &&str) -> bool {
        self.as_wire_str() == *other
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn lint_code_serde_round_trip() {
        let code = LintCode::E300;
        let wire = serde_json::to_value(code).unwrap();
        assert_eq!(wire, json!("E300"));
        let back: LintCode = serde_json::from_value(wire).unwrap();
        assert_eq!(back, code);
    }

    #[test]
    fn registry_variant_count_matches_json() {
        assert_eq!(LintCode::ALL.len(), 180);
    }
}
