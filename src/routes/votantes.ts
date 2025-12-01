import { Router } from "express";
import express from "express";
import { pool } from "../db";
import bcrypt from "bcrypt";

const router = Router();

/* -------------------------------------------------------------------------- */
/* 📌 AUMENTAR LÍMITE DE REQUEST PARA FOTOS BASE64                            */
/* -------------------------------------------------------------------------- */
router.use((req, res, next) => {
  // Permite fotos de hasta 20 MB
  express.json({ limit: "20mb" })(req, res, next);
});

/* -------------------------------------------------------------------------- */
/* 🟢 GENERAR ID AUTOMÁTICO (VT-000123)                                       */
/* -------------------------------------------------------------------------- */
async function generarNuevoID(prefijo: string) {
  const result = await pool.query(
    "SELECT identificacion FROM votantes WHERE identificacion LIKE $1 ORDER BY identificacion DESC LIMIT 1",
    [`${prefijo}-%`]
  );

  if (result.rowCount === 0) return `${prefijo}-000001`;

  const ultimoID = result.rows[0].identificacion;
  const numero = parseInt(ultimoID.split("-")[1]) + 1;

  return `${prefijo}-${numero.toString().padStart(6, "0")}`;
}

/* -------------------------------------------------------------------------- */
/* 🟢 REGISTRAR VOTANTE                                                       */
/* -------------------------------------------------------------------------- */
router.post("/", async (req, res) => {
  try {
    const {
      nombre,
      iglesia,
      votacion_id,
      generarAutomatico,
      identificacion,
      prefijo,
      contraseña,
      foto,
      generarPasswordAutomatico,
    } = req.body;

    if (!nombre || !votacion_id) {
      return res.status(400).json({ error: "Faltan campos obligatorios." });
    }

    /* 🔹 Si Flutter NO envía generarAutomatico,
       lo convertimos correctamente a booleano */
    const auto = Boolean(generarAutomatico);
    const autoPass = Boolean(generarPasswordAutomatico);

    // 1️⃣ Generar o usar ID
    let idFinal = identificacion || null;

    if (auto) {
      idFinal = await generarNuevoID(prefijo || "VT");
    }

    // Validación de ID único
    const validar = await pool.query(
      "SELECT * FROM votantes WHERE identificacion = $1",
      [idFinal]
    );

    if ((validar.rowCount ?? 0) > 0) {
      return res.status(400).json({ error: "El ID ya existe." });
    }

    // 2️⃣ Generar o usar contraseña
    let passwordPlana = contraseña;

    if (autoPass) {
      passwordPlana = Math.random().toString(36).substring(2, 8).toUpperCase();
    }

    const hash = await bcrypt.hash(passwordPlana, 10);

    // 3️⃣ Guardar votante
    const result = await pool.query(
      `INSERT INTO votantes (nombre, iglesia, identificacion, contraseña, contraseña_plana, votacion_id, foto)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       RETURNING id, nombre, iglesia, identificacion, contraseña_plana, votacion_id, foto`,
      [
        nombre,
        iglesia || null,
        idFinal,
        hash,
        passwordPlana,
        votacion_id,
        foto || null,
      ]
    );

    res.status(201).json({
      votante: result.rows[0],
      contraseña_plana: passwordPlana,
    });
  } catch (error) {
    console.error("Error registrando votante:", error);
    res.status(500).json({ error: "Error registrando votante." });
  }
});

/* -------------------------------------------------------------------------- */
/* 🟠 LISTAR VOTANTES                                                         */
/* -------------------------------------------------------------------------- */
router.get("/listar", async (_req, res) => {
  try {
    const result = await pool.query(`
      SELECT 
        v.id, v.nombre, v.iglesia, v.identificacion, 
        v.foto, v.contraseña_plana,
        t.nombre AS votacion_nombre
      FROM votantes v
      JOIN votaciones t ON t.id = v.votacion_id
      ORDER BY v.id ASC
    `);

    res.json(result.rows);
  } catch (error) {
    console.error("Error al listar votantes:", error);
    res.status(500).json({ error: "Error al listar votantes." });
  }
});

/* -------------------------------------------------------------------------- */
/* 🟠 EDITAR VOTANTE                                                          */
/* -------------------------------------------------------------------------- */
router.put("/:id", async (req, res) => {
  try {
    const { id } = req.params;
    const { nombre, iglesia, identificacion, contraseña_plana, foto } = req.body;

    let hash = null;

    if (contraseña_plana) {
      hash = await bcrypt.hash(contraseña_plana, 10);
    }

    const result = await pool.query(
      `
      UPDATE votantes 
      SET nombre = $1,
          iglesia = $2,
          identificacion = $3,
          contraseña_plana = COALESCE($4, contraseña_plana),
          contraseña = COALESCE($5, contraseña),
          foto = COALESCE($6, foto)
      WHERE id = $7
      RETURNING *
    `,
      [
        nombre,
        iglesia,
        identificacion,
        contraseña_plana,
        hash,
        foto,
        id,
      ]
    );

    res.json({ mensaje: "Votante actualizado", votante: result.rows[0] });
  } catch (error) {
    console.error("Error editando votante:", error);
    res.status(500).json({ error: "Error editando votante." });
  }
});

/* -------------------------------------------------------------------------- */
/* 🔴 ELIMINAR VOTANTE                                                        */
/* -------------------------------------------------------------------------- */
router.delete("/:id", async (req, res) => {
  try {
    const { id } = req.params;

    const result = await pool.query(
      "DELETE FROM votantes WHERE id = $1 RETURNING *",
      [id]
    );

    if (result.rowCount === 0) {
      return res.status(404).json({ error: "Votante no encontrado." });
    }

    res.json({ mensaje: "Votante eliminado correctamente." });
  } catch (error) {
    console.error("Error eliminando votante:", error);
    res.status(500).json({ error: "Error eliminando votante." });
  }
});

/* -------------------------------------------------------------------------- */
/* 🔵 LOGIN VOTANTE (APP MÓVIL)                                               */
/* -------------------------------------------------------------------------- */
router.post("/login", async (req, res) => {
  try {
    const { identificacion, contraseña } = req.body;

    const result = await pool.query(
      "SELECT * FROM votantes WHERE identificacion = $1",
      [identificacion]
    );

    if (result.rowCount === 0) {
      return res.status(404).json({ error: "Votante no encontrado." });
    }

    const votante = result.rows[0];

    const match = await bcrypt.compare(contraseña, votante.contraseña);

    if (!match) {
      return res.status(401).json({ error: "Contraseña incorrecta." });
    }

    res.json({
      mensaje: "Login exitoso",
      votante_id: votante.id,
      votacion_id: votante.votacion_id,
      nombre: votante.nombre,
    });
  } catch (error) {
    console.error("Error en login:", error);
    res.status(500).json({ error: "Error en login." });
  }
});

export default router;