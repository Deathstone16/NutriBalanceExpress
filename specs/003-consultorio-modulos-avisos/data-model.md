# Modelo de datos · Consultorio, perfil y módulos

El consultorio proviene de la sesión autorizada. El perfil usa exclusivamente el usuario de esa sesión. Los integrantes comparten la configuración y preferencias del consultorio; mantienen perfiles individuales. Las escrituras incluyen versión y se ejecutan en una transacción serializable. Configuración y módulos comparten versión para prevenir sobreescrituras concurrentes.

## Prisma

Agregar `configuracion ConfiguracionConsultorio?` y `preferenciasModulo PreferenciaModulo[]` a Consultorio, y `perfilProfesional PerfilProfesional?` a Usuario.

```prisma
model ConfiguracionConsultorio {
  consultorioId String @id @map("clinic_id") @db.Uuid
  zonaHoraria String @default("America/Argentina/Buenos_Aires") @map("time_zone") @db.VarChar(100)
  direccion String? @map("address") @db.VarChar(300)
  enlaceSalaOnline String? @map("online_room_url") @db.VarChar(2000)
  modalidades String[] @default(["in_person", "online"]) @map("modalities")
  duracionBaseMinutos Int @default(30) @map("default_duration_minutes")
  franjas Json @map("weekly_slots")
  version Int @default(1)
  actualizadoEn DateTime @default(now()) @updatedAt @map("updated_at") @db.Timestamptz(3)
  consultorio Consultorio @relation(fields: [consultorioId], references: [id], onDelete: Restrict)
  @@map("clinic_settings")
}

model PerfilProfesional {
  usuarioId String @id @map("user_id") @db.Uuid
  especialidad String? @map("specialty") @db.VarChar(120)
  matriculas String[] @default([]) @map("registrations")
  fotoUrl String? @map("photo_url") @db.VarChar(2000)
  version Int @default(1)
  actualizadoEn DateTime @default(now()) @updatedAt @map("updated_at") @db.Timestamptz(3)
  usuario Usuario @relation(fields: [usuarioId], references: [id], onDelete: Restrict)
  @@map("professional_profiles")
}

model PreferenciaModulo {
  consultorioId String @map("clinic_id") @db.Uuid
  modulo String @db.VarChar(40)
  habilitado Boolean @default(true) @map("enabled")
  consultorio Consultorio @relation(fields: [consultorioId], references: [id], onDelete: Restrict)
  @@id([consultorioId, modulo])
  @@map("module_preferences")
}
```

Sin fila se proyectan valores iniciales: versión 0, lunes a viernes 09:00–17:00, 30 minutos, zona de Buenos Aires. La primera escritura crea versión 1. Las franjas son objetos `{day,start,end}`, día ISO 1–7, horas locales HH:mm; no atraviesan medianoche. Franjas contiguas son válidas; las solapadas se rechazan.

Los módulos API `gestation`, `bioimpedance`, `laboratories`, `billing` corresponden a permisos comerciales `gestacion`, `mediciones`, `laboratorios`, `cobranzas`. La licencia conserva su snapshot; guardar preferencias no modifica planes ni licencias.
