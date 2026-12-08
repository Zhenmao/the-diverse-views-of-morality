d3.csv("data/data.csv", d3.autoType).then((csv) => {
  ///////////////////////////////////////////////////////////
  //// Data processing //////////////////////////////////////
  ///////////////////////////////////////////////////////////
  const [data, grouped, rowNames] = processData(csv);

  function processData(csv) {
    const rowNames = csv.columns.slice(2);
    const data = csv
      .flatMap((r) => {
        const name = r[csv.columns[0]];
        const code = r[csv.columns[1]];
        return rowNames.map((rowName) => {
          const value = r[rowName];
          return {
            name,
            code,
            rowName,
            value,
          };
        });
      })
      .filter((d) => d.value !== null);

    const grouped = d3.rollup(
      data,
      (v) => {
        const d = v[0];
        return {
          name: d.name,
          code: d.code,
          data: v,
        };
      },
      (d) => d.name,
    );

    return [data, grouped, rowNames];
  }

  ///////////////////////////////////////////////////////////
  //// Highlights control ///////////////////////////////////
  ///////////////////////////////////////////////////////////
  new SlimSelect({
    select: "#highlightsSelect",
    data: [...grouped.values()].map((d) => ({
      value: d.name,
      text: `(${d.code}) ${d.name}`,
      html: `<span class="option__code">${d.code}</span> <span class="option__name">${d.name}</span>`,
    })),
    settings: {
      placeholderText: "Select upto 3 countries",
      closeOnSelect: false,
      allowDeselect: true,
      maxSelected: 3,
    },
    events: {
      afterChange: (selected) => {
        highlights = selected.map((d) => d.value);
        renderHighlights();
      },
    },
  });

  ///////////////////////////////////////////////////////////
  //// Setup ////////////////////////////////////////////////
  ///////////////////////////////////////////////////////////
  let width,
    height,
    rowHeight,
    highlights = [];

  const dotRadius = 10;
  const rowGap = 16;
  const marginTop = 32;
  const marginRight = dotRadius;
  const marginBottom = 0;
  const marginLeft = dotRadius;
  const highlightStrokeWidth = 2;

  const x = d3.scaleLinear().domain([0, 100]);

  const ticks = [0, 25, 50, 75, 100];

  const color = d3
    .scaleThreshold()
    .domain(ticks.slice(1, -1))
    .range(["#689abc", "#a4c2d7", "#efa8a3", "#dd6c68"]);

  const y = d3.scaleBand().domain(rowNames).align(1);

  const highlightLine = d3
    .line()
    .x((d) => d.x)
    .y((d) => d.y)
    .curve(d3.curveMonotoneY);

  const formatValue = (d) => `${d}%`;

  ///////////////////////////////////////////////////////////
  //// Render ///////////////////////////////////////////////
  ///////////////////////////////////////////////////////////
  const container = d3.select("#chart");
  const svg = container.append("svg");
  const xAxisG = svg.append("g").attr("class", "axis");
  const yAxisG = svg.append("g").attr("class", "axis");
  const highlightsG = svg.append("g").attr("class", "highlights");
  const dotsG = svg.append("g").attr("class", "dots");
  const tooltip = container.append("div").attr("class", "tooltip");

  new ResizeObserver((entries) =>
    entries.forEach((entry) => resized(entry.contentRect)),
  ).observe(container.node());

  function resized(contentRect) {
    width = contentRect.width;
    const rowHeightMultiplier = width <= 480 ? 16 : 12;
    rowHeight = rowHeightMultiplier * dotRadius;
    height = marginTop + marginBottom + (rowGap + rowHeight) * rowNames.length;

    x.range([marginLeft, width - marginRight]);

    y.range([marginTop, height - marginBottom])
      .paddingInner(rowGap / (rowGap + rowHeight))
      .paddingOuter((rowGap / (rowGap + rowHeight)) * 0.5);

    computeLayout();

    svg
      .attr("width", width)
      .attr("height", height)
      .attr("viewBox", [0, 0, width, height]);

    render();
  }

  function render() {
    renderXAxis();
    renderYAxis();
    renderDots();
    renderHighlights();
  }

  function renderXAxis() {
    xAxisG
      .attr("transform", `translate(0,${marginTop - 8})`)
      .selectChildren()
      .data(ticks)
      .join((enter) =>
        enter
          .append("g")
          .attr("class", "tick")
          .call((g) => g.append("line").attr("y2", -8))
          .call((g) =>
            g
              .append("text")
              .attr("text-anchor", "middle")
              .attr("y", -12)
              .text(formatValue),
          ),
      )
      .attr("transform", (d) => `translate(${x(d)},0)`);
  }

  function renderYAxis() {
    yAxisG
      .attr("transform", `translate(${marginLeft},0)`)
      .selectChildren()
      .data(rowNames)
      .join((enter) =>
        enter
          .append("g")
          .attr("class", "tick")
          .call((g) => g.append("line"))
          .call((g) =>
            g
              .append("text")
              .attr("class", "row-name")
              .text((d) => d),
          ),
      )
      .attr("transform", (d) => `translate(0,${y(d) + rowHeight / 2})`)
      .call((g) =>
        g.select("line").attr("x2", width - marginLeft - marginRight),
      )
      .call((g) => g.select("text").attr("y", -rowHeight / 2));
  }

  function renderDots() {
    dotsG
      .selectChildren()
      .data(data)
      .join((enter) =>
        enter
          .append("g")
          .attr("class", "dot")
          .call((g) =>
            g
              .append("circle")
              .attr("r", (d) => d.r)
              .attr("fill", (d) => color(d.value)),
          )
          .call((g) =>
            g
              .append("text")
              .attr("text-anchor", "middle")
              .attr("dominant-baseline", "central")
              .text((d) => d.code),
          )
          .on("pointerenter", entered)
          .on("pointerleave", left),
      )
      .attr("transform", (d) => `translate(${d.x},${d.y})`);
  }

  function renderHighlights() {
    const highlighG = highlightsG
      .selectChildren()
      .data(
        highlights.map((name) => grouped.get(name)),
        (d) => d.name,
      )
      .join((enter) =>
        enter
          .append("g")
          .attr("class", "highlight")
          .call((g) =>
            g.append("path").attr("stroke-width", highlightStrokeWidth),
          )
          .call((g) => g.append("g")),
      );

    highlighG.select("path").attr("d", (d) => highlightLine(d.data));

    highlighG
      .select("g")
      .selectChildren()
      .data((d) => d.data)
      .join((enter) =>
        enter
          .append("circle")
          .attr("r", dotRadius + highlightStrokeWidth / 2)
          .attr("stroke-width", highlightStrokeWidth),
      )
      .attr("transform", (d) => `translate(${d.x},${d.y})`);
  }

  ///////////////////////////////////////////////////////////
  //// Tooltip //////////////////////////////////////////////
  ///////////////////////////////////////////////////////////
  function entered(event, d) {
    d3.select(this).classed("is-active", true);

    tooltip
      .html(
        /*html*/ `
      <div>${d.name}</div>  
      <div>${formatValue(d.value)}</div>  
    `,
      )
      .style("--color-fill", color(d.value))
      .classed("is-active", true);

    const boundsRect = container.node().getBoundingClientRect();
    const anchorRect = this.getBoundingClientRect();
    const tipRect = tooltip.node().getBoundingClientRect();
    let x =
      anchorRect.left +
      anchorRect.width / 2 -
      tipRect.width / 2 -
      boundsRect.left;
    if (x < 0) {
      x = 0;
    } else if (x + tipRect.width > boundsRect.width) {
      x = boundsRect.width - tipRect.width;
    }
    let y = anchorRect.top - 8 - tipRect.height - boundsRect.top;
    if (y < 0) {
      y = anchorRect + 8 - boundsRect.top;
    }
    tooltip.style("transform", `translate(${x}px,${y}px)`);
  }

  function left() {
    d3.select(this).classed("is-active", false);

    tooltip.classed("is-active", false);
  }

  ///////////////////////////////////////////////////////////
  //// Layout ///////////////////////////////////////////////
  ///////////////////////////////////////////////////////////
  function computeLayout() {
    data.forEach((d) => {
      d.cx = d.x = x(d.value);
      d.cy = d.y = y(d.rowName) + rowHeight / 2;
      d.r = dotRadius;
    });
    beeswarm(data);
  }

  function beeswarm(
    data,
    { gap = 1, ticks = 300, xStrength = 0.8, yStrength = 0.05 } = {},
  ) {
    d3.forceSimulation(data)
      .force("x", d3.forceX((d) => d.cx).strength(xStrength))
      .force("y", d3.forceY((d) => d.cy).strength(yStrength))
      .force(
        "collide",
        d3
          .forceCollide()
          .radius((d) => d.r + gap)
          .iterations(2),
      )
      .tick(ticks)
      .stop();
  }
});
