import React from 'react';
import { render, screen } from '@testing-library/react';
import AttemptsSidebar from './AttemptsSidebar';

const intento = (id, nombre, sebAlertas = []) => ({
  id,
  user: { nombre },
  puntaje: 80,
  calificacionManual: null,
  sebAlertas,
});

describe('AttemptsSidebar', () => {
  it('marca sólo los intentos con alertas de SEB (#83)', () => {
    render(
      <AttemptsSidebar
        attempts={[
          intento(1, 'Ana'),
          intento(2, 'Beto', ['El navegador no se identifica como Safe Exam Browser']),
        ]}
        onSelect={() => {}}
      />
    );

    const alertas = screen.getAllByRole('img', { name: /Puede no haber rendido con Safe Exam Browser/ });
    expect(alertas).toHaveLength(1);
    expect(alertas[0].getAttribute('aria-label')).toBe(
      'Puede no haber rendido con Safe Exam Browser: El navegador no se identifica como Safe Exam Browser'
    );
    expect(screen.getByText('Beto').closest('td').contains(alertas[0])).toBe(true);
  });
});
