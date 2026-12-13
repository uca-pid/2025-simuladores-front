const cargarModulo = () => {
  let modulo;
  jest.isolateModules(() => {
    modulo = require('./clavesSEB');
  });
  return modulo;
};

afterEach(() => {
  delete window.SafeExamBrowser;
  window.history.replaceState({}, '', '/');
});

describe('headersSEB', () => {
  it('does not add headers outside SEB', () => {
    const { headersSEB } = cargarModulo();

    expect(headersSEB()).toEqual({});
  });

  it('sends the JS API hash with the URL the page loaded with', () => {
    window.history.replaceState({}, '', '/exam-attempt/1/seb/8/codigo#parte');
    window.SafeExamBrowser = { security: { configKey: 'hash-de-carga' } };
    const { headersSEB } = cargarModulo();

    window.history.replaceState({}, '', '/exam-attempt/1');

    expect(headersSEB()).toEqual({
      'X-SEB-Config-Key-Hash': 'hash-de-carga',
      'X-SEB-Page-Url': 'http://localhost/exam-attempt/1/seb/8/codigo',
    });
  });

  it('uses the current URL when SEB recalculates the hash', () => {
    window.SafeExamBrowser = { security: { configKey: 'hash-de-carga' } };
    const { headersSEB } = cargarModulo();

    window.history.replaceState({}, '', '/exam-attempt/1');
    window.SafeExamBrowser.security.configKey = 'hash-nuevo';

    expect(headersSEB()).toEqual({
      'X-SEB-Config-Key-Hash': 'hash-nuevo',
      'X-SEB-Page-Url': 'http://localhost/exam-attempt/1',
    });
  });
});

describe('actualizarClavesSEB', () => {
  it('calls updateKeys on SEB 3.0 before reading the hash', async () => {
    const security = {
      updateKeys: jest.fn((callback) => {
        security.configKey = 'hash-actualizado';
        callback();
      }),
    };
    window.SafeExamBrowser = { security };
    const { actualizarClavesSEB, headersSEB } = cargarModulo();

    await actualizarClavesSEB();

    expect(security.updateKeys).toHaveBeenCalledTimes(1);
    expect(headersSEB()['X-SEB-Config-Key-Hash']).toBe('hash-actualizado');
  });

  it('does not call updateKeys when the hash is already loaded', async () => {
    const security = { configKey: 'hash-de-carga', updateKeys: jest.fn() };
    window.SafeExamBrowser = { security };
    const { actualizarClavesSEB } = cargarModulo();

    await actualizarClavesSEB();

    expect(security.updateKeys).not.toHaveBeenCalled();
  });
});

describe('actualizarClavesSEB inside SEB for Windows', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('waits until SEB injects the JS API', async () => {
    jest.spyOn(navigator, 'userAgent', 'get').mockReturnValue('Mozilla/5.0 SEB/3.10');
    window.history.replaceState({}, '', '/exam-attempt/1/seb/8/codigo');
    const { actualizarClavesSEB, headersSEB } = cargarModulo();
    setTimeout(() => {
      window.SafeExamBrowser = { security: { configKey: 'hash-tardio', updateKeys: (callback) => callback() } };
    }, 120);

    await actualizarClavesSEB();

    expect(headersSEB()).toEqual({
      'X-SEB-Config-Key-Hash': 'hash-tardio',
      'X-SEB-Page-Url': 'http://localhost/exam-attempt/1/seb/8/codigo',
    });
  });

  it('does not wait outside SEB', async () => {
    const { actualizarClavesSEB } = cargarModulo();
    const inicio = Date.now();

    await actualizarClavesSEB();

    expect(Date.now() - inicio).toBeLessThan(50);
  });
});
