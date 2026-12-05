"use strict";

const chart = document.getElementById("nz-ghg-chart");
const categories = ["Sh", "Da", "Be", "Ca", "OA", "Co", "Ga", "Pe", "Fu"];
const categoryLabels = ["Sheep", "Dairy cattle", "Beef cattle", "Total cattle (before 1950)",
                        "Other agriculture", "Coal", "Gas", "Liquid petroleum", "Fugitive emissions"];
const colors = ["#339D36", "#7CBF33", "#A0D664", "#A8A513", "#C7E7A3",
                "#13376D", "#558ED5", "#8EB4E3", "#C6D9F1"];
const namespace = "http://www.w3.org/2000/svg";

function svgElement(name, attributes, text) {
    const element = document.createElementNS(namespace, name);
    for (const [key, value] of Object.entries(attributes)) element.setAttribute(key, value);
    if (text !== undefined) element.textContent = text;
    return element;
}

function drawChart(csv) {
    const lines = csv.trim().split(/\r?\n/);
    if (lines.shift() !== "key,value,date") throw new Error("Unexpected chart data header");
    const series = new Map(categories.map(key => [key, []]));
    for (const line of lines) {
        const [key, rawValue, rawYear, extra] = line.split(",");
        const value = Number(rawValue) / 1000;
        const year = Number(rawYear);
        if (extra !== undefined || !categories.includes(key) || !rawValue || !rawYear ||
            !Number.isFinite(value) || value < 0 || !Number.isInteger(year)) {
            throw new Error("Invalid chart data row: " + line);
        }
        series.get(key).push({year, value});
    }
    // The two 1950 samples represent different livestock classifications and must both be retained.
    const years = series.get(categories[0]).map(point => point.year);
    if (years.length < 2 || years.some((year, i) => i > 0 && year < years[i - 1]) ||
        categories.some(key => series.get(key).length !== years.length ||
            series.get(key).some((point, i) => point.year !== years[i]))) {
        throw new Error("Incomplete chart data");
    }
    const maximum = Math.max(...years.map((_, i) =>
        categories.reduce((total, key) => total + series.get(key)[i].value, 0))) * 1.005;
    if (maximum <= 0) throw new Error("Chart data has no positive values");

    const left = 50, top = 20, width = 800, height = 450;
    const start = Date.UTC(years[0], 0, 1), end = Date.UTC(years[years.length - 1], 0, 1);
    const x = year => left + width * (Date.UTC(year, 0, 1) - start) / (end - start);
    const y = value => top + height * (1 - value / maximum);
    const svg = svgElement("svg", {
        viewBox: "0 0 880 500", width: "880", height: "500",
        role: "img", "aria-label": "New Zealand greenhouse gas emissions, 1861 to 2012, in MtCO2e",
        style: "max-width:100%;height:auto"
    });
    const totals = years.map(() => 0);
    categories.forEach((key, index) => {
        const lower = [...totals];
        const upper = years.map((_, i) => {
            const total = totals[i] + series.get(key)[i].value;
            totals[i] = total;
            return total;
        });
        const topEdge = years.map((year, i) => `${x(year)},${y(upper[i])}`);
        const bottomEdge = years.map((year, i) => `${x(year)},${y(lower[i])}`).reverse();
        svg.append(svgElement("path", {
            class: "layer", fill: colors[index],
            d: "M" + topEdge.join("L") + "L" + bottomEdge.join("L") + "Z"
        }));
    });

    const axis = svgElement("g", {fill: "none", stroke: "black"});
    axis.append(svgElement("path", {
        d: `M${left},${top}V${top + height}H${left + width}V${top}`
    }));
    svg.append(axis);
    const labels = svgElement("g", {"font-size": "10", fill: "black"});
    for (let year = Math.ceil(years[0] / 10) * 10; year <= years[years.length - 1]; year += 10) {
        const px = x(year);
        axis.append(svgElement("path", {d: `M${px},${top + height}v6`}));
        labels.append(svgElement("text", {x: px, y: top + height + 18, "text-anchor": "middle"}, year));
    }
    for (let value = 0; value <= maximum; value += 10) {
        const py = y(value);
        axis.append(svgElement("path", {d: `M${left},${py}h-6 M${left + width},${py}h6`}));
        labels.append(svgElement("text", {x: left - 9, y: py + 3, "text-anchor": "end"}, value));
        labels.append(svgElement("text", {x: left + width + 9, y: py + 3}, value));
    }
    labels.append(svgElement("text", {
        transform: `translate(15,${top + height / 2}) rotate(-90)`, "text-anchor": "middle",
        "font-size": "12"
    }, "Emissions (MtCO2e)"));
    svg.append(labels);
    const legend = document.createElement("ul");
    legend.setAttribute("aria-label", "Chart legend, from bottom to top");
    legend.style.cssText = "display:flex;flex-wrap:wrap;gap:0.4em 1em;list-style:none;padding:0;margin:0.5em 0";
    categories.forEach((key, index) => {
        const item = document.createElement("li");
        const swatch = document.createElement("span");
        swatch.setAttribute("aria-hidden", "true");
        swatch.style.cssText = `display:inline-block;width:1em;height:1em;margin-right:0.35em;vertical-align:middle;background:${colors[index]}`;
        item.append(swatch, document.createTextNode(categoryLabels[index]));
        legend.append(item);
    });
    chart.replaceChildren(svg, legend);
}

fetch("data/NZGHGhistory.csv")
    .then(response => {
        if (!response.ok) throw new Error("HTTP " + response.status);
        return response.text();
    })
    .then(drawChart)
    .catch(error => {
        console.error("Could not display New Zealand emissions chart:", error);
        chart.textContent = "The emissions chart could not be loaded. Please try again later.";
        chart.setAttribute("role", "alert");
    });
