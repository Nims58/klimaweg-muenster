const fs = require("fs");
const proj4 = require("proj4");
const crs = proj4("+proj=utm +zone=32 +datum=WGS84 +units=m +no_defs", "EPSG:4326");
const utm2wgs = ([x, y]) => { const r = crs.forward([x, y]); return [r[0], r[1]]; };

const c = fs.readFileSync("public/data/muenster_bike.graphml", "utf8");

// Edge attribute key ids (hardcoded from inspection)
const K = {
  geometry: "d38", highway: "d13", surface: "d17", smoothness: "d48",
  cycleway: "d42", lit: "d19", width: "d49", name: "d15", oneway: "d20",
  shade10: "d30", shade13: "d31", shade16: "d32", shade19: "d33",
  shadeWinter: "d34", floodDepth: "d35", iceIndex: "d36",
  surfaceMain: "d25", length: "d22", osmid: "d12",
};

// Nodes
const nodes = new Map();
const nodeRe = /<node id="([^"]+)"[^>]*>([\s\S]*?)<\/node>/g;
let m;
while ((m = nodeRe.exec(c)) !== null) {
  const body = m[2];
  const xs = body.match(/<data key="d7">([^<]*)<\/data>/);
  const ys = body.match(/<data key="d6">([^<]*)<\/data>/);
  if (xs && ys) nodes.set(m[1], [parseFloat(xs[1]), parseFloat(ys[1])]);
}

function attr(body, key) {
  const mm = body.match(new RegExp("<data key=\"" + key + "\">([^<]*)</data>"));
  return mm ? mm[1] : null;
}

const features = [];
const highwayCounts = {};
let withGeom = 0, straight = 0;
const edgeRe = /<edge source="([^"]+)" target="([^"]+)"[^>]*>([\s\S]*?)<\/edge>/g;
while ((m = edgeRe.exec(c)) !== null) {
  const body = m[3];
  const geomStr = attr(body, K.geometry);
  let coords;
  if (geomStr) {
    const inner = geomStr.replace(/^LINESTRING\s*\(/, "").replace(/\)$/, "");
    coords = inner.split(", ").map((cp) => {
      const [x, y] = cp.split(" ").map(Number);
      return utm2wgs([x, y]);
    });
    withGeom++;
  } else {
    const s = nodes.get(m[1]), t = nodes.get(m[2]);
    if (!s || !t) continue;
    coords = [utm2wgs(s), utm2wgs(t)];
    straight++;
  }
  if (coords.length < 2 || coords.some((p) => !isFinite(p[0]) || !isFinite(p[1]))) continue;

  const highway = attr(body, K.highway) || "unknown";
  highwayCounts[highway] = (highwayCounts[highway] || 0) + 1;

  features.push({
    type: "Feature",
    properties: {
      highway,
      surface: attr(body, K.surface),
      smoothness: attr(body, K.smoothness),
      cycleway: attr(body, K.cycleway),
      lit: attr(body, K.lit),
      width: attr(body, K.width),
      name: attr(body, K.name),
      oneway: attr(body, K.oneway),
      // Weather-relevant attrs (used by the explainability / scenario engine later)
      shade10: attr(body, K.shade10) ? +attr(body, K.shade10) : null,
      shade13: attr(body, K.shade13) ? +attr(body, K.shade13) : null,
      shade16: attr(body, K.shade16) ? +attr(body, K.shade16) : null,
      shade19: attr(body, K.shade19) ? +attr(body, K.shade19) : null,
      shadeWinter: attr(body, K.shadeWinter) ? +attr(body, K.shadeWinter) : null,
      floodDepth: attr(body, K.floodDepth) ? +attr(body, K.floodDepth) : null,
      iceIndex: attr(body, K.iceIndex) ? +attr(body, K.iceIndex) : null,
      surfaceMain: attr(body, K.surfaceMain),
    },
    geometry: { type: "LineString", coordinates: coords },
  });
}

console.log("withGeom=", withGeom, "straight=", straight, "total=", features.length);
console.log("highways:", JSON.stringify(highwayCounts));

// Sample
fs.writeFileSync("public/data/_bikes_sample.geojson", JSON.stringify({ type: "FeatureCollection", features: features.slice(0, 300) }));
// Full
fs.writeFileSync("public/data/bike-network-attr.geojson", JSON.stringify({ type: "FeatureCollection", features }));

let minx=180, maxx=-180, miny=90, maxy=-90;
for (const f of features) for (const [lon,lat] of f.geometry.coordinates){ if(lon<minx)minx=lon; if(lon>maxx)maxx=lon; if(lat<miny)miny=lat; if(lat>maxy)maxy=lat; }
console.log("bbox: lon", minx.toFixed(4), "-", maxx.toFixed(4), " lat", miny.toFixed(4), "-", maxy.toFixed(4));
console.log("center:", ((minx+maxx)/2).toFixed(5), ((miny+maxy)/2).toFixed(5));
const bytes = fs.statSync("public/data/bike-network-attr.geojson").size;
console.log("output size:", (bytes/1024/1024).toFixed(1), "MB");
