import { armarTextoRetiro, esHoraValida } from './horario-retiro';

describe('horario de retiro', () => {
  it('valida el formato HH:MM', () => {
    expect(esHoraValida('09:30')).toBe(true);
    expect(esHoraValida('23:59')).toBe(true);
    expect(esHoraValida('24:00')).toBe(false);
    expect(esHoraValida('9:30')).toBe(false);
    expect(esHoraValida('10:60')).toBe(false);
    expect(esHoraValida('')).toBe(false);
  });

  it('arma el texto con dirección, días y horas', () => {
    expect(armarTextoRetiro('Av. Colón 100', 'Lunes a viernes', '10:00', '18:00')).toBe(
      'Av. Colón 100 · Lunes a viernes de 10:00 a 18:00 hs',
    );
  });

  it('omite lo que no está cargado o es inválido', () => {
    expect(armarTextoRetiro('Av. Colón 100', '', '', '')).toBe('Av. Colón 100');
    expect(armarTextoRetiro('Av. Colón 100', '', '10:00', '')).toBe('Av. Colón 100');
    expect(armarTextoRetiro('', '', '', '')).toBe('');
  });
});
