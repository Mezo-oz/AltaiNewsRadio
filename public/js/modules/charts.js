/**
 * Charts Module
 * Sparklines and data visualizations
 */

/**
 * Draw sparkline chart
 * @param {number[]} values - Array of probability values (0-100)
 * @param {Array} osintPoints - Optional OSINT impact points
 * @param {number} divergence - Divergence from Polymarket
 * @returns {string} SVG markup
 */
export function drawSparkline(values, osintPoints = [], divergence = 0) {
  if (!values || values.length === 0) {
    return '<svg width="100" height="30"><text x="5" y="20" fill="#64748b" font-size="10">No data</text></svg>';
  }
  
  const width = 100;
  const height = 30;
  const padding = 2;
  
  const min = Math.min(...values, 0);
  const max = Math.max(...values, 100);
  const range = max - min || 1;
  
  // Create SVG path
  const points = values.map((v, i) => {
    const x = padding + (i / (values.length - 1 || 1)) * (width - 2 * padding);
    const y = height - padding - ((v - min) / range) * (height - 2 * padding);
    return `${x},${y}`;
  });
  
  const pathD = `M ${points.join(' L ')}`;
  
  // Determine color based on trend and divergence
  let strokeColor = '#a78bfa'; // Default purple
  if (values.length >= 2) {
    const lastVal = values[values.length - 1];
    const firstVal = values[0];
    const trend = lastVal - firstVal;
    
    if (Math.abs(divergence) > 10) {
      strokeColor = divergence > 0 ? '#4ade80' : '#f87171'; // Green/Red for high divergence
    } else if (trend > 5) {
      strokeColor = '#4ade80'; // Green for upward
    } else if (trend < -5) {
      strokeColor = '#f87171'; // Red for downward
    }
  }
  
  // Create gradient background
  const gradientId = `grad-${Math.random().toString(36).substr(2, 9)}`;
  
  let svg = `
    <svg width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">
      <defs>
        <linearGradient id="${gradientId}" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" style="stop-color:${strokeColor};stop-opacity:0.3"/>
          <stop offset="100%" style="stop-color:${strokeColor};stop-opacity:0"/>
        </linearGradient>
      </defs>
      
      <!-- Area fill -->
      <path d="${pathD} L ${width - padding},${height - padding} L ${padding},${height - padding} Z" 
            fill="url(#${gradientId})" />
      
      <!-- Line -->
      <path d="${pathD}" fill="none" stroke="${strokeColor}" stroke-width="1.5" stroke-linecap="round"/>
      
      <!-- Last point dot -->
      <circle cx="${points[points.length - 1].split(',')[0]}" 
              cy="${points[points.length - 1].split(',')[1]}" 
              r="2.5" fill="${strokeColor}"/>
  `;
  
  // Add OSINT impact markers if provided
  if (osintPoints && osintPoints.length > 0) {
    osintPoints.forEach((op, idx) => {
      if (op.index !== undefined && op.index < values.length) {
        const x = padding + (op.index / (values.length - 1 || 1)) * (width - 2 * padding);
        const y = height - padding - ((values[op.index] - min) / range) * (height - 2 * padding);
        const color = op.delta > 0 ? '#4ade80' : '#f87171';
        
        svg += `<circle cx="${x}" cy="${y}" r="3" fill="${color}" stroke="#1e293b" stroke-width="1"/>`;
      }
    });
  }
  
  svg += '</svg>';
  return svg;
}

/**
 * Draw mini bar chart
 */
export function drawMiniBar(value, max = 100, width = 60, height = 8) {
  const fillWidth = Math.min((value / max) * width, width);
  
  let color = '#a78bfa';
  if (value > 70) color = '#4ade80';
  else if (value < 30) color = '#f87171';
  else if (value > 50) color = '#fbbf24';
  
  return `
    <svg width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">
      <rect x="0" y="0" width="${width}" height="${height}" fill="#1e293b" rx="2"/>
      <rect x="0" y="0" width="${fillWidth}" height="${height}" fill="${color}" rx="2"/>
    </svg>
  `;
}

/**
 * Draw comparison chart (AIE vs Polymarket)
 */
export function drawComparisonChart(aieValue, polyValue, width = 120, height = 40) {
  const barHeight = 12;
  const gap = 4;
  
  const aieWidth = (aieValue / 100) * width;
  const polyWidth = (polyValue / 100) * width;
  
  const diff = aieValue - polyValue;
  const aieColor = diff > 5 ? '#4ade80' : diff < -5 ? '#f87171' : '#a78bfa';
  
  return `
    <svg width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">
      <!-- AIE Bar -->
      <rect x="0" y="0" width="${width}" height="${barHeight}" fill="#1e293b" rx="2"/>
      <rect x="0" y="0" width="${aieWidth}" height="${barHeight}" fill="${aieColor}" rx="2"/>
      <text x="${aieWidth + 4}" y="${barHeight - 2}" fill="#cbd5e1" font-size="8">AIE ${aieValue}%</text>
      
      <!-- Poly Bar -->
      <rect x="0" y="${barHeight + gap}" width="${width}" height="${barHeight}" fill="#1e293b" rx="2"/>
      <rect x="0" y="${barHeight + gap}" width="${polyWidth}" height="${barHeight}" fill="#64748b" rx="2"/>
      <text x="${polyWidth + 4}" y="${barHeight + gap + barHeight - 2}" fill="#94a3b8" font-size="8">PM ${polyValue}%</text>
      
      <!-- Divergence indicator -->
      <text x="${width / 2}" y="${height - 2}" fill="${aieColor}" font-size="9" text-anchor="middle">
        ${diff > 0 ? '+' : ''}${diff}pp
      </text>
    </svg>
  `;
}

/**
 * Draw gauge chart
 */
export function drawGauge(value, label = '', size = 60) {
  const centerX = size / 2;
  const centerY = size / 2;
  const radius = size / 2 - 5;
  
  // Calculate arc
  const startAngle = -135 * (Math.PI / 180);
  const endAngle = 135 * (Math.PI / 180);
  const valueAngle = startAngle + (value / 100) * (endAngle - startAngle);
  
  const startX = centerX + radius * Math.cos(startAngle);
  const startY = centerY + radius * Math.sin(startAngle);
  const endX = centerX + radius * Math.cos(endAngle);
  const endY = centerY + radius * Math.sin(endAngle);
  const valueX = centerX + radius * Math.cos(valueAngle);
  const valueY = centerY + radius * Math.sin(valueAngle);
  
  let color = '#a78bfa';
  if (value > 70) color = '#4ade80';
  else if (value < 30) color = '#f87171';
  else if (value > 50) color = '#fbbf24';
  
  return `
    <svg width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">
      <!-- Background arc -->
      <path d="M ${startX} ${startY} A ${radius} ${radius} 0 1 1 ${endX} ${endY}"
            fill="none" stroke="#1e293b" stroke-width="6" stroke-linecap="round"/>
      
      <!-- Value arc -->
      <path d="M ${startX} ${startY} A ${radius} ${radius} 0 ${value > 50 ? 1 : 0} 1 ${valueX} ${valueY}"
            fill="none" stroke="${color}" stroke-width="6" stroke-linecap="round"/>
      
      <!-- Center text -->
      <text x="${centerX}" y="${centerY + 2}" fill="#e2e8f0" font-size="12" font-weight="bold" text-anchor="middle">
        ${value}%
      </text>
      ${label ? `
        <text x="${centerX}" y="${centerY + 14}" fill="#94a3b8" font-size="8" text-anchor="middle">
          ${label}
        </text>
      ` : ''}
    </svg>
  `;
}

/**
 * Draw trend indicator
 */
export function drawTrendIndicator(current, previous) {
  if (previous === null || previous === undefined) {
    return '<span class="trend-indicator new">NEW</span>';
  }
  
  const diff = current - previous;
  
  if (Math.abs(diff) < 2) {
    return '<span class="trend-indicator stable">→</span>';
  }
  
  if (diff > 0) {
    const arrows = diff > 10 ? '▲▲' : '▲';
    return `<span class="trend-indicator up">${arrows} +${diff.toFixed(0)}</span>`;
  } else {
    const arrows = diff < -10 ? '▼▼' : '▼';
    return `<span class="trend-indicator down">${arrows} ${diff.toFixed(0)}</span>`;
  }
}
