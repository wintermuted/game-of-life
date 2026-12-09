terraform {
  required_version = ">= 1.11.0, < 2.0.0"
  backend "s3" {
    key                         = "game-of-life/hosted-development/terraform.tfstate"
    region                      = "auto"
    use_lockfile                = true
    use_path_style              = true
    skip_credentials_validation = true
    skip_metadata_api_check     = true
    skip_region_validation      = true
    skip_requesting_account_id  = true
    skip_s3_checksum            = true
  }
  required_providers {
    neon = {
      source  = "neondatabase/neon"
      version = "0.19.0-beta.5"
    }
  }
}

provider "neon" {}
