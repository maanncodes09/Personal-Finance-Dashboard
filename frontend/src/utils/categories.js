const COLORS = {
  Food: '#a78bfa', Transport: '#7c4dff', Shopping: '#f0abfc', Bills: '#5b34d6', Education: '#5eead4',
  Entertainment: '#fbbf24', Healthcare: '#fb7185', Travel: '#7dd3fc', Others: '#94a3b8',
};
export const colorFor = (category) => COLORS[category] || '#c4b5fd';
