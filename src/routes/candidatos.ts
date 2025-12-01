import { Router } from 'express';
import { pool } from '../db';

const router = Router();

// 🔹 Crear un nuevo candidato
router.post('/', async (req, res) => {
  try {
    const { nombre, imagen, votacion_id } = req.body;

    if (!nombre || !votacion_id) {
      return res.status(400).json({ error: 'Nombre y votacion_id son obligatorios.' });
    }

    const result = await pool.query(
      'INSERT INTO candidatos (nombre, imagen, votacion_id) VALUES ($1, $2, $3) RETURNING *',
      [nombre, imagen || null, votacion_id]
    );

    res.status(201).json(result.rows[0]);
  } catch (error) {
    console.error('Error al crear candidato:', error);
    res.status(500).json({ error: 'Error al crear candidato.' });
  }
});

// 🔹 Obtener todos los candidatos de una votación
router.get('/:votacion_id', async (req, res) => {
  try {
    const { votacion_id } = req.params;

    const result = await pool.query(
      'SELECT * FROM candidatos WHERE votacion_id = $1 ORDER BY id ASC',
      [votacion_id]
    );

    res.json(result.rows);
  } catch (error) {
    console.error('Error al obtener candidatos:', error);
    res.status(500).json({ error: 'Error al obtener candidatos.' });
  }
});

// 🔹 Eliminar un candidato (opcional)
router.delete('/:id', async (req, res) => {
  try {
    const { id } = req.params;

    const result = await pool.query('DELETE FROM candidatos WHERE id = $1 RETURNING *', [id]);

    if (result.rowCount === 0) {
      return res.status(404).json({ error: 'Candidato no encontrado.' });
    }

    res.json({ mensaje: 'Candidato eliminado correctamente.' });
  } catch (error) {
    console.error('Error al eliminar candidato:', error);
    res.status(500).json({ error: 'Error al eliminar candidato.' });
  }
});

export default router;