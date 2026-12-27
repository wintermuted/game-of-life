import { CoordinateParseError, parseCoordinates } from './coordinateParser';
import { LifeGrid } from '../interfaces';

function toBooleanGrid(grid: LifeGrid): Record<string, true> {
  return Object.fromEntries(Object.keys(grid).map((coordinate) => [coordinate, true]));
}

describe('parseCoordinates', () => {
  describe('JSON format', () => {
    test('parses valid JSON format', () => {
      const input = '{ "1,0": true, "0,1": true, "1,1": true }';
      const expected: LifeGrid = {
        '1,0': true,
        '0,1': true,
        '1,1': true,
      };
      expect(toBooleanGrid(parseCoordinates(input))).toStrictEqual(expected);
    });

    test('parses JSON with negative coordinates', () => {
      const input = '{ "-1,0": true, "0,-1": true }';
      const expected: LifeGrid = {
        '-1,0': true,
        '0,-1': true,
      };
      expect(toBooleanGrid(parseCoordinates(input))).toStrictEqual(expected);
    });

    test('throws error for invalid JSON', () => {
      const input = '{ "1,0": true, "0,1": }';
      expect(() => parseCoordinates(input)).toThrow('Invalid JSON format');
    });

    test('throws error for JSON with invalid coordinate format', () => {
      const input = '{ "1": true, "2": true }';
      expect(() => parseCoordinates(input)).toThrow('Invalid coordinate format');
    });

    test('throws error for empty JSON', () => {
      const input = '{}';
      expect(() => parseCoordinates(input)).toThrow('No valid coordinates found in JSON');
    });

    test('rejects JSON keys like 1.0 or 1e2 and writes the rest as grid keys', () => {
      expect(() => parseCoordinates('{ "1.0,2": true }')).toThrow('Invalid coordinate format');
      expect(() => parseCoordinates('{ "1e2,0": true }')).toThrow('Invalid coordinate format');
      expect(toBooleanGrid(parseCoordinates('{ " 1, 2": true, "-0,03": true }'))).toStrictEqual({
        '1,2': true,
        '0,3': true,
      });
    });
  });

  describe('coordinate list format', () => {
    test('parses space-separated coordinates', () => {
      const input = '1 0 0 1 1 1';
      const expected: LifeGrid = {
        '1,0': true,
        '0,1': true,
        '1,1': true,
      };
      expect(toBooleanGrid(parseCoordinates(input))).toStrictEqual(expected);
    });

    test('parses newline-separated coordinates', () => {
      const input = '1 0\n0 1\n1 1';
      const expected: LifeGrid = {
        '1,0': true,
        '0,1': true,
        '1,1': true,
      };
      expect(toBooleanGrid(parseCoordinates(input))).toStrictEqual(expected);
    });

    test('parses comma-separated coordinates', () => {
      const input = '1,0,0,1,1,1';
      const expected: LifeGrid = {
        '1,0': true,
        '0,1': true,
        '1,1': true,
      };
      expect(toBooleanGrid(parseCoordinates(input))).toStrictEqual(expected);
    });

    test('parses mixed separators', () => {
      const input = '1,0 0,1\n1,1';
      const expected: LifeGrid = {
        '1,0': true,
        '0,1': true,
        '1,1': true,
      };
      expect(toBooleanGrid(parseCoordinates(input))).toStrictEqual(expected);
    });

    test('parses negative coordinates', () => {
      const input = '-1 0 0 -1';
      const expected: LifeGrid = {
        '-1,0': true,
        '0,-1': true,
      };
      expect(toBooleanGrid(parseCoordinates(input))).toStrictEqual(expected);
    });

    test('throws error for odd number of coordinates', () => {
      const input = '1 0 0';
      expect(() => parseCoordinates(input)).toThrow('Coordinates must come in x,y pairs');
    });

    test('throws error for non-integer coordinates', () => {
      const input = '1.5 0';
      expect(() => parseCoordinates(input)).toThrow('coordinates must be integers');
    });

    test('throws error for non-numeric coordinates', () => {
      const input = 'a b';
      expect(() => parseCoordinates(input)).toThrow('coordinates must be integers');
    });

    test.each(['1.0 2', '1e2 0', '0x1 0', '1 2.0'])(
      'rejects %s, which Number reads as an integer but is not written as one',
      (input) => {
        expect(() => parseCoordinates(input)).toThrow('coordinates must be integers');
      },
    );

    test('writes signs, leading zeros and -0 the way grid keys are stored', () => {
      expect(toBooleanGrid(parseCoordinates('+01 -0 -007 3'))).toStrictEqual({
        '1,0': true,
        '-7,3': true,
      });
    });
  });

  describe('edge cases', () => {
    test('throws a CoordinateParseError with a code and detail a UI can translate', () => {
      expect.assertions(4);
      try {
        parseCoordinates('{"a,b": true}');
      } catch (error) {
        expect(error).toBeInstanceOf(CoordinateParseError);
        expect((error as CoordinateParseError).code).toBe('invalidCoordinateFormat');
        expect((error as CoordinateParseError).detail).toBe('a,b');
        expect((error as CoordinateParseError).message).toBe('Invalid coordinate format: a,b');
      }
    });

    test('throws error for empty input', () => {
      expect(() => parseCoordinates('')).toThrow('Input cannot be empty');
    });

    test('throws error for whitespace-only input', () => {
      expect(() => parseCoordinates('   ')).toThrow('Input cannot be empty');
    });

    test('handles extra whitespace', () => {
      const input = '  1  0   0  1  ';
      const expected: LifeGrid = {
        '1,0': true,
        '0,1': true,
      };
      expect(toBooleanGrid(parseCoordinates(input))).toStrictEqual(expected);
    });
  });
});
