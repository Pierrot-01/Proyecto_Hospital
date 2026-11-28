import { describe, it, expect } from 'vitest';
import {
  BASES_DE_PRUEBA_AUTORIZADAS,
  HOSTS_DE_PRUEBA_AUTORIZADOS,
  PUERTOS_DE_PRUEBA_AUTORIZADOS,
  extraerNombreBaseDatos,
  normalizarHost,
  parsearDestinoBaseDatos,
  validarAislamientoBaseDatos,
} from '../../integration/helpers/db';
import {
  validarAislamientoRedis,
  REDIS_DB_INDEX_PRUEBAS_AUTORIZADOS,
} from '../../integration/helpers/redis';

describe('Aislamiento de pruebas y verificación de PostgreSQL (A1)', () => {
  it('contiene únicamente las bases de datos, hosts y puertos autorizados en listas blancas', () => {
    expect(BASES_DE_PRUEBA_AUTORIZADAS.has('hhrh_test')).toBe(true);
    expect(BASES_DE_PRUEBA_AUTORIZADAS.has('otro_test')).toBe(false);
    expect(BASES_DE_PRUEBA_AUTORIZADAS.has('hhrh')).toBe(false);

    expect(HOSTS_DE_PRUEBA_AUTORIZADOS.has('localhost')).toBe(true);
    expect(HOSTS_DE_PRUEBA_AUTORIZADOS.has('127.0.0.1')).toBe(true);
    expect(HOSTS_DE_PRUEBA_AUTORIZADOS.has('otro-servidor')).toBe(false);

    expect(PUERTOS_DE_PRUEBA_AUTORIZADOS.has(5432)).toBe(true);
    expect(PUERTOS_DE_PRUEBA_AUTORIZADOS.has(5433)).toBe(false);
  });

  it('normaliza adecuadamente 127.0.0.1 y localhost al mismo identificador', () => {
    expect(normalizarHost('127.0.0.1')).toBe('localhost');
    expect(normalizarHost('localhost')).toBe('localhost');
    expect(normalizarHost('::1')).toBe('localhost');
    expect(normalizarHost('db.internal')).toBe('db.internal');
  });

  it('extrae el nombre de la base de datos a partir de URLs válidas', () => {
    expect(
      extraerNombreBaseDatos('postgresql://hhrh_admin:pass@localhost:5432/hhrh_test'),
    ).toBe('hhrh_test');
    expect(
      extraerNombreBaseDatos('postgres://user:pass@127.0.0.1:5432/hhrh_test?sslmode=disable'),
    ).toBe('hhrh_test');
  });

  it('rechaza URLs sin nombre de base de datos o con formato inválido', () => {
    expect(() => extraerNombreBaseDatos('postgresql://user:pass@localhost:5432/')).toThrow(
      /no especifica una base/,
    );
    expect(() => extraerNombreBaseDatos('not-a-valid-url')).toThrow(/inválido/);
  });

  it('rechaza la ejecución si DATABASE_ADMIN_URL o DATABASE_URL están ausentes', () => {
    expect(() =>
      validarAislamientoBaseDatos(
        undefined,
        'postgresql://hhrh_app:pass@localhost:5432/hhrh_test',
      ),
    ).toThrow(/DATABASE_ADMIN_URL no está definida/);

    expect(() =>
      validarAislamientoBaseDatos(
        'postgresql://hhrh_admin:pass@localhost:5432/hhrh_test',
        undefined,
      ),
    ).toThrow(/DATABASE_URL no está definida/);
  });

  it('rechaza tajantemente intentos de sobrescribir host mediante query parameters', () => {
    const urlConHostParam =
      'postgresql://hhrh_admin:pass@127.0.0.1:5432/hhrh_test?host=otro-servidor';
    expect(() => parsearDestinoBaseDatos(urlConHostParam)).toThrow(
      /La URL contiene el parámetro no permitido 'host'/,
    );
    expect(() =>
      validarAislamientoBaseDatos(
        urlConHostParam,
        'postgresql://hhrh_app:pass@localhost:5432/hhrh_test',
      ),
    ).toThrow(/La URL contiene el parámetro no permitido 'host'/);
  });

  it('rechaza tajantemente intentos de sobrescribir puerto mediante query parameters', () => {
    const urlConPortParam = 'postgresql://hhrh_admin:pass@127.0.0.1:5432/hhrh_test?port=5433';
    expect(() => parsearDestinoBaseDatos(urlConPortParam)).toThrow(
      /La URL contiene el parámetro no permitido 'port'/,
    );
    expect(() =>
      validarAislamientoBaseDatos(
        urlConPortParam,
        'postgresql://hhrh_app:pass@localhost:5432/hhrh_test',
      ),
    ).toThrow(/La URL contiene el parámetro no permitido 'port'/);
  });

  it('rechaza tajantemente intentos de sobrescribir database mediante query parameters', () => {
    const urlConDbParam =
      'postgresql://hhrh_admin:pass@127.0.0.1:5432/hhrh_test?database=otra_base';
    expect(() => parsearDestinoBaseDatos(urlConDbParam)).toThrow(
      /La URL contiene el parámetro no permitido 'database'/,
    );
  });

  it('rechaza la ejecución si las dos URLs apuntan a bases de datos distintas', () => {
    expect(() =>
      validarAislamientoBaseDatos(
        'postgresql://hhrh_admin:pass@localhost:5432/hhrh_test',
        'postgresql://hhrh_app:pass@localhost:5432/otra_base',
      ),
    ).toThrow(/no es una base de datos de pruebas autorizada|apuntan a 'otra_base'/);
  });

  it('rechaza la ejecución si un host no está autorizado para pruebas', () => {
    expect(() =>
      validarAislamientoBaseDatos(
        'postgresql://hhrh_admin:pass@servidor-externo.internal:5432/hhrh_test',
        'postgresql://hhrh_app:pass@servidor-externo.internal:5432/hhrh_test',
      ),
    ).toThrow(/no está autorizado para pruebas/);
  });

  it('rechaza la ejecución si un puerto no está autorizado para pruebas', () => {
    expect(() =>
      validarAislamientoBaseDatos(
        'postgresql://hhrh_admin:pass@localhost:5433/hhrh_test',
        'postgresql://hhrh_app:pass@localhost:5433/hhrh_test',
      ),
    ).toThrow(/Puerto 5433 no está autorizado para pruebas/);
  });

  it('rechaza bases que contengan "test" pero no estén en la lista blanca explícita', () => {
    expect(() =>
      validarAislamientoBaseDatos(
        'postgresql://hhrh_admin:pass@localhost:5432/otro_test',
        'postgresql://hhrh_app:pass@localhost:5432/otro_test',
      ),
    ).toThrow(/no es una base de datos de pruebas autorizada/);

    expect(() =>
      validarAislamientoBaseDatos(
        'postgresql://hhrh_admin:pass@localhost:5432/test_general',
        'postgresql://hhrh_app:pass@localhost:5432/test_general',
      ),
    ).toThrow(/no es una base de datos de pruebas autorizada/);
  });

  it('rechaza tajantemente bases de datos productivas o de desarrollo no autorizadas', () => {
    expect(() =>
      validarAislamientoBaseDatos(
        'postgresql://hhrh_admin:pass@localhost:5432/hhrh',
        'postgresql://hhrh_app:pass@localhost:5432/hhrh',
      ),
    ).toThrow(/no es una base de datos de pruebas autorizada/);

    expect(() =>
      validarAislamientoBaseDatos(
        'postgresql://hhrh_admin:pass@localhost:5432/hhrh_dev',
        'postgresql://hhrh_app:pass@localhost:5432/hhrh_dev',
      ),
    ).toThrow(/no es una base de datos de pruebas autorizada/);

    expect(() =>
      validarAislamientoBaseDatos(
        'postgresql://postgres:pass@localhost:5432/postgres',
        'postgresql://postgres:pass@localhost:5432/postgres',
      ),
    ).toThrow(/no es una base de datos de pruebas autorizada/);
  });

  it('garantiza la no filtración de credenciales sensibles en mensajes de error', () => {
    const passwordSecreta = 'SuperSecretP4ssw0rd999';
    const usuarioSecreto = 'usuario_critico_admin';
    const urlInvalidaConCredenciales = `postgresql://${usuarioSecreto}:${passwordSecreta}@localhost:invalid-port/hhrh_test`;

    try {
      parsearDestinoBaseDatos(urlInvalidaConCredenciales);
      expect.unreachable('Debería haber fallado por puerto inválido');
    } catch (error) {
      const mensaje = (error as Error).message;
      expect(mensaje).not.toContain(passwordSecreta);
      expect(mensaje).not.toContain(usuarioSecreto);
      expect(mensaje).toContain('Formato de URL de base de datos inválido');
    }

    const urlMalformadaConCredenciales = `postgresql://${usuarioSecreto}:${passwordSecreta}@[invalid_ipv6/hhrh_test`;
    try {
      parsearDestinoBaseDatos(urlMalformadaConCredenciales);
      expect.unreachable('Debería haber fallado por URL malformada');
    } catch (error) {
      const mensaje = (error as Error).message;
      expect(mensaje).not.toContain(passwordSecreta);
      expect(mensaje).not.toContain(usuarioSecreto);
      expect(mensaje).toContain('Formato de URL de base de datos inválido');
    }

    try {
      validarAislamientoBaseDatos(
        `postgresql://${usuarioSecreto}:${passwordSecreta}@localhost:5432/base_no_autorizada`,
        `postgresql://${usuarioSecreto}:${passwordSecreta}@localhost:5432/base_no_autorizada`,
      );
      expect.unreachable('Debería haber fallado por base no autorizada');
    } catch (error) {
      const mensaje = (error as Error).message;
      expect(mensaje).not.toContain(passwordSecreta);
      expect(mensaje).not.toContain(usuarioSecreto);
      expect(mensaje).toContain('base_no_autorizada');
    }
  });

  it('permite la ejecución cuando ambas conexiones coinciden en host, puerto y base autorizada', () => {
    const resultado = validarAislamientoBaseDatos(
      'postgresql://hhrh_admin:hhrh_admin_password@127.0.0.1:5432/hhrh_test',
      'postgresql://hhrh_app:hhrh_dev_password@localhost:5432/hhrh_test',
    );
    expect(resultado.database).toBe('hhrh_test');
    expect(resultado.host).toBe('localhost');
    expect(resultado.port).toBe(5432);
  });
});

describe('Aislamiento de pruebas y verificación de Redis (A3)', () => {
  it('contiene únicamente las bases lógicas de Redis autorizadas para pruebas', () => {
    expect(REDIS_DB_INDEX_PRUEBAS_AUTORIZADOS.has(1)).toBe(true);
    expect(REDIS_DB_INDEX_PRUEBAS_AUTORIZADOS.has(2)).toBe(true);
    expect(REDIS_DB_INDEX_PRUEBAS_AUTORIZADOS.has(0)).toBe(false);
  });

  it('rechaza la ejecución si REDIS_URL está ausente o vacía', () => {
    expect(() => validarAislamientoRedis(undefined)).toThrow(/REDIS_URL no está definida/);
    expect(() => validarAislamientoRedis('')).toThrow(/REDIS_URL no está definida/);
  });

  it('rechaza protocolos no soportados en REDIS_URL', () => {
    expect(() => validarAislamientoRedis('http://localhost:6379/1')).toThrow(/Protocolo Redis no soportado/);
    expect(() => validarAislamientoRedis('postgresql://localhost:6379/1')).toThrow(/Protocolo Redis no soportado/);
  });

  it('rechaza URLs sin base lógica especificada (que por defecto usarían la base 0 de desarrollo)', () => {
    expect(() => validarAislamientoRedis('redis://localhost:6379')).toThrow(
      /no especifica una base de datos lógica dedicada/,
    );
    expect(() => validarAislamientoRedis('redis://localhost:6379/')).toThrow(
      /no especifica una base de datos lógica dedicada/,
    );
  });

  it('rechaza tajantemente la base 0 de Redis (base de desarrollo/producción)', () => {
    expect(() => validarAislamientoRedis('redis://localhost:6379/0')).toThrow(
      /apunta a la base 0 \(desarrollo\/producción\)/,
    );
  });

  it('rechaza hosts o puertos no autorizados en REDIS_URL', () => {
    expect(() => validarAislamientoRedis('redis://redis-externo.internal:6379/1')).toThrow(
      /Host Redis 'redis-externo\.internal' no está autorizado/,
    );
    expect(() => validarAislamientoRedis('redis://localhost:6380/1')).toThrow(
      /Puerto Redis 6380 no está autorizado/,
    );
  });

  it('rechaza parámetros de consulta no permitidos en REDIS_URL', () => {
    expect(() => validarAislamientoRedis('redis://localhost:6379/1?db=0')).toThrow(
      /contiene el parámetro no permitido 'db'/,
    );
  });

  it('permite una configuración de Redis válida apuntando a DB 1 dedicada', () => {
    const res = validarAislamientoRedis('redis://localhost:6379/1');
    expect(res.host).toBe('localhost');
    expect(res.port).toBe(6379);
    expect(res.dbIndex).toBe(1);

    const resIp = validarAislamientoRedis('redis://127.0.0.1:6379/2');
    expect(resIp.host).toBe('localhost');
    expect(resIp.port).toBe(6379);
    expect(resIp.dbIndex).toBe(2);
  });
});
