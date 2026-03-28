# andasy.hcl app configuration file generated for umuhinzihub-be on Wednesday, 19-Nov-25 15:34:02 SAST
#
# See https://github.com/quarksgroup/andasy-cli for information about how to use this file.

app_name = "umuhinzihub-be"

app {

  env = {}

  port = 3000

  compute {
    cpu      = 1
    memory   = 256
    cpu_kind = "shared"
  }

  process {
    name = "umuhinzihub-be"
  }

}
