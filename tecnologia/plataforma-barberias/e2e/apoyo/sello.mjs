// Sello de una corrida: AAAA-MM-DD-HHmm en la hora de la barbería (America/Lima), como las carpetas de evidencia/carga.
export function selloAhora(ahora = new Date()) {
  const partes = Object.fromEntries(
    new Intl.DateTimeFormat('en-CA', {
      timeZone: 'America/Lima',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    })
      .formatToParts(ahora)
      .map((p) => [p.type, p.value]),
  );
  return `${partes.year}-${partes.month}-${partes.day}-${partes.hour}${partes.minute}`;
}
