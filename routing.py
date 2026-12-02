# routing core (reused by FastAPI later)
 
"""
KlimaWege Münster – scenario routing core.

Cost per edge:   cost_e = t_e * (1 + w * x_e)
Constraint:      T(route) <= max((1 + cap) * T_fastest, T_fastest + min_extra_s)
w is found by bisection: the largest w whose route still satisfies the cap.
"""
from __future__ import annotations

import math
from dataclasses import dataclass

import geopandas as gpd
import networkx as nx
import osmnx as ox
from pyproj import Transformer
from shapely.geometry import LineString

# ------------------------------------------------------------------
# Configuration (design choices -> justify / test in evaluation)
# ------------------------------------------------------------------
FLOAT_ATTRS = ["travel_time", "shade_10", "shade_13", "shade_16", "shade_19",
               "shade_winter", "flood_depth", "ice_index", "svf", "dist_water"]
INT_ATTRS = ["edge_id", "is_bridge", "is_tunnel", "contraflow", "has_raster_data"]

SHADE_SLOTS = [10, 13, 16, 19]     # hours with a shade raster

SCENARIOS = {
    #        max weight     relative cap   always allow at least
    "cool":  dict(w_max=3.0, cap=0.25, min_extra_s=120),
    "flood": dict(w_max=5.0, cap=0.50, min_extra_s=180),
    "ice":   dict(w_max=4.0, cap=0.30, min_extra_s=120),
}
FLOOD_BLOCK_DEPTH = 0.10   # m; deeper edges are removed in the flood scenario
ICE_PRONE = 0.5            # ice_index above this counts as "icing-prone"
MIN_GAIN = 0.10            # adapted route must cut exposure by >= 10 %
MAX_SNAP_DIST = 250        # m; warn if origin/destination is far from network


# ------------------------------------------------------------------
# Exposure and cost functions
# ------------------------------------------------------------------
def slot_weights(hour: float) -> dict[str, float]:
    """Linear interpolation between shade time slots.
    14.5 h -> {'shade_13': 0.5, 'shade_16': 0.5}"""
    h = min(max(hour, SHADE_SLOTS[0]), SHADE_SLOTS[-1])
    for a, b in zip(SHADE_SLOTS[:-1], SHADE_SLOTS[1:]):
        if h <= b:
            f = (h - a) / (b - a)
            return {f"shade_{a}": 1 - f, f"shade_{b}": f}


def make_exposure(scenario: str, hour: float = 13.0):
    """Returns a function: edge attributes -> exposure in [0, 1]."""
    if scenario == "cool":
        sw = slot_weights(hour)
        def x(d):
            return sum(wt * d[attr] for attr, wt in sw.items())
    elif scenario == "flood":
        def x(d):
            if d["is_tunnel"]:
                return 1.0                       # underpasses: maximum penalty
            return d["flood_depth"] / FLOOD_BLOCK_DEPTH
    elif scenario == "ice":
        def x(d):
            return d["ice_index"]
    else:
        raise ValueError(f"Unknown scenario: {scenario}")
    return lambda d: min(max(x(d), 0.0), 1.0)


def make_cost(exposure, w: float):
    """NetworkX weight function. On a MultiDiGraph `edges` is
    {key: attr_dict} for all parallel edges u->v; we take the cheapest."""
    def cost(u, v, edges):
        return min(d["travel_time"] * (1.0 + w * exposure(d))
                   for d in edges.values())
    return cost


# ------------------------------------------------------------------
# Result container
# ------------------------------------------------------------------
@dataclass
class Route:
    edges: list         # [(u, v, key, attr_dict), ...]
    w: float            # weight that produced this route
    time_s: float       # T(P)
    length_m: float
    exposed_s: float    # X(P) = sum(t_e * x_e)


# ------------------------------------------------------------------
# Router
# ------------------------------------------------------------------
class Router:
    def __init__(self, graphml_path):
        self.G = ox.load_graphml(
            graphml_path,
            edge_dtypes={**{a: float for a in FLOAT_ATTRS},
                         **{a: int for a in INT_ATTRS}},
        )
        self.crs = self.G.graph["crs"]
        self._to_graph_crs = Transformer.from_crs(4326, self.crs, always_xy=True)

        # fastest possible speed -> admissible A* heuristic
        self.v_max = max(d["length"] / d["travel_time"]
                         for _, _, d in self.G.edges(data=True)
                         if d["travel_time"] > 0)
        self.build_flood_graph()

    def build_flood_graph(self):
        """Copy of the graph without edges deeper than FLOOD_BLOCK_DEPTH.
        Call again whenever edge attributes change."""
        self.G_flood = self.G.copy()
        blocked = [(u, v, k) for u, v, k, d in self.G.edges(keys=True, data=True)
                   if d["flood_depth"] > FLOOD_BLOCK_DEPTH]
        self.G_flood.remove_edges_from(blocked)
        self.n_blocked = len(blocked)

    # ---------- helpers ----------
    def nearest_node(self, lat, lon):
        x, y = self._to_graph_crs.transform(lon, lat)
        node, dist = ox.distance.nearest_nodes(self.G, x, y, return_dist=True)
        if dist > MAX_SNAP_DIST:
            print(f"Warning: point ({lat}, {lon}) is {dist:.0f} m from the network")
        return node

    def _heuristic(self, a, b):
        """Straight-line distance / max speed: never overestimates the
        remaining cost, so A* stays exact."""
        na, nb = self.G.nodes[a], self.G.nodes[b]
        return math.hypot(na["x"] - nb["x"], na["y"] - nb["y"]) / self.v_max

    def _solve(self, G, orig, dest, exposure, w) -> Route:
        """One shortest-path run for a fixed w."""
        cost = make_cost(exposure, w)
        path = nx.astar_path(G, orig, dest, heuristic=self._heuristic, weight=cost)

        edges = []
        for u, v in zip(path[:-1], path[1:]):
            par = G[u][v]                                   # parallel edges
            k = min(par, key=lambda k: cost(u, v, {k: par[k]}))
            edges.append((u, v, k, par[k]))

        return Route(
            edges=edges, w=w,
            time_s=sum(d["travel_time"] for *_, d in edges),
            length_m=sum(d["length"] for *_, d in edges),
            exposed_s=sum(d["travel_time"] * exposure(d) for *_, d in edges),
        )

    def _best_within_cap(self, G, orig, dest, exposure, w_max, t_allowed,
                         n_iter=7) -> Route:
        """Bisection over w: least-exposure route that satisfies the cap."""
        r = self._solve(G, orig, dest, exposure, w_max)
        if r.time_s <= t_allowed:
            return r                                   # strongest avoidance fits

        best = self._solve(G, orig, dest, exposure, 0.0)
        if best.time_s > t_allowed:
            return best                                # nothing on G fits the cap

        lo, hi = 0.0, w_max
        for _ in range(n_iter):
            mid = (lo + hi) / 2
            r = self._solve(G, orig, dest, exposure, mid)
            if r.time_s <= t_allowed:
                best, lo = r, mid                      # fits -> try stronger
            else:
                hi = mid                               # too long -> weaker
        return best

    # ---------- metrics ----------
    def metrics(self, r: Route, scenario: str) -> dict:
        m = {"time_min": round(r.time_s / 60, 1),
             "length_km": round(r.length_m / 1000, 2)}
        if scenario == "cool":
            m["sun_min"] = round(r.exposed_s / 60, 1)
            m["sun_share_pct"] = round(100 * r.exposed_s / max(r.time_s, 1e-9), 1)
        elif scenario == "flood":
            risky = [d for *_, d in r.edges
                     if d["flood_depth"] > FLOOD_BLOCK_DEPTH or d["is_tunnel"]]
            m["flood_segments"] = len(risky)
            m["flood_length_m"] = round(sum(d["length"] for d in risky))
        elif scenario == "ice":
            m["icy_length_m"] = round(sum(d["length"] for *_, d in r.edges
                                          if d["ice_index"] >= ICE_PRONE))
        return m

    # ---------- main entry point ----------
    def route(self, orig, dest, scenario: str, hour: float = 13.0) -> dict:
        """orig, dest: (lat, lon). hour: departure time as decimal hour."""
        cfg = SCENARIOS[scenario]
        exposure = make_exposure(scenario, hour)
        o, d = self.nearest_node(*orig), self.nearest_node(*dest)
        if o == d:
            raise ValueError("Origin and destination snap to the same node")

        flags = []
        if scenario == "cool" and not (8 <= hour <= 21):
            flags.append("outside_daylight_hours")

        # 1) baseline on the full graph
        fastest = self._solve(self.G, o, d, exposure, 0.0)
        t_allowed = max((1 + cfg["cap"]) * fastest.time_s,
                        fastest.time_s + cfg["min_extra_s"])

        # 2) adapted route
        if scenario == "flood":
            try:
                adapted = self._best_within_cap(self.G_flood, o, d, exposure,
                                                cfg["w_max"], t_allowed)
                if adapted.time_s > t_allowed:
                    flags.append("detour_cap_exceeded_for_safety")
            except nx.NetworkXNoPath:
                flags.append("no_flood_free_route")
                adapted = self._best_within_cap(self.G, o, d, exposure,
                                                cfg["w_max"], t_allowed)
        else:
            adapted = self._best_within_cap(self.G, o, d, exposure,
                                            cfg["w_max"], t_allowed)

        # 3) minimum benefit rule
        gain = (1 - adapted.exposed_s / fastest.exposed_s
                if fastest.exposed_s > 0 else 0.0)
        if gain < MIN_GAIN and scenario != "flood":
            flags.append("fastest_already_suitable")
            adapted = fastest

        fm, am = self.metrics(fastest, scenario), self.metrics(adapted, scenario)
        return {
            "scenario": scenario,
            "hour": hour,
            "w_used": adapted.w,
            "flags": flags,
            "fastest": {"metrics": fm, "route": fastest},
            "adapted": {"metrics": am, "route": adapted},
            "comparison": {
                "extra_time_min": round((adapted.time_s - fastest.time_s) / 60, 1),
                "detour_pct": round(100 * (adapted.time_s / fastest.time_s - 1), 1),
                "extra_length_m": round(adapted.length_m - fastest.length_m),
                "exposure_reduction_pct": round(100 * gain, 1) if adapted is not fastest else 0.0,
            },
        }

    # ---------- for map display & evaluation ----------
    def to_gdf(self, r: Route) -> gpd.GeoDataFrame:
        rows = []
        for u, v, k, d in r.edges:
            geom = d.get("geometry")
            if geom is None:
                nu, nv = self.G.nodes[u], self.G.nodes[v]
                geom = LineString([(nu["x"], nu["y"]), (nv["x"], nv["y"])])
            rows.append({"edge_id": d["edge_id"], "hw": d["hw"],
                         "length": d["length"], "travel_time": d["travel_time"],
                         "geometry": geom})
        return gpd.GeoDataFrame(rows, geometry="geometry", crs=self.crs)

    def tradeoff_curve(self, orig, dest, scenario, hour=13.0,
                       ws=(0, 0.25, 0.5, 1, 2, 4, 8)):
        """Pareto points (w, time_min, exposed_min) -> for the evaluation chapter."""
        exposure = make_exposure(scenario, hour)
        o, d = self.nearest_node(*orig), self.nearest_node(*dest)
        out = []
        for w in ws:
            r = self._solve(self.G, o, d, exposure, w)
            out.append((w, round(r.time_s / 60, 2), round(r.exposed_s / 60, 2)))
        return out