import { separarBrinco } from '../brinco';

describe('separarBrinco', () => {
  it('separa prefixo e número', () => {
    expect(separarBrinco('IZ-104')).toEqual({ prefixo: 'IZ', numero: '104' });
    expect(separarBrinco('BR54321')).toEqual({ prefixo: 'BR', numero: '54321' });
    expect(separarBrinco('FB-A-095')).toEqual({ prefixo: 'FB-A', numero: '095' });
    expect(separarBrinco('131')).toEqual({ prefixo: '', numero: '131' });
    expect(separarBrinco('MIMOSA')).toEqual({ prefixo: '', numero: 'MIMOSA' });
    expect(separarBrinco('A1B22')).toEqual({ prefixo: 'A1B', numero: '22' });
    expect(separarBrinco('1234567890')).toEqual({ prefixo: '', numero: '1234567890' });
  });
});
