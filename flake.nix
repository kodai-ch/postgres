{
  description = "donnees - Node.js TypeScript development environment with PostgreSQL";

  inputs = {
    nixpkgs.url = "github:NixOS/nixpkgs/nixos-unstable";
    flake-parts.url = "github:hercules-ci/flake-parts";
    process-compose-flake.url = "github:Platonic-Systems/process-compose-flake";
    services-flake.url = "github:juspay/services-flake";
  };

  outputs = inputs@{ flake-parts, ... }:
    flake-parts.lib.mkFlake { inherit inputs; } {
      systems = [ "x86_64-linux" "aarch64-linux" "aarch64-darwin" "x86_64-darwin" ];

      imports = [
        inputs.process-compose-flake.flakeModule
      ];

      perSystem = { config, pkgs, ... }: {
        # Process-compose configuration with PostgreSQL service
        process-compose."services" = {
          imports = [
            inputs.services-flake.processComposeModules.default
          ];

          services.postgres."donnees" = {
            enable = true;
            initialDatabases = [ { name = "donnees"; } ];
          };
        };

        # Development shell with Node.js, TypeScript, pnpm, and PostgreSQL client
        devShells.default = pkgs.mkShell {
          packages = with pkgs; [
            nodejs_latest
            nodePackages.pnpm
            typescript
            # PostgreSQL client tools
            postgresql_16
          ];

          shellHook = ''
            export PATH="${pkgs.nodejs_latest}/bin:$PATH"
            
            # Set DATABASE_URL for the application
            export DATABASE_URL="postgresql://localhost:5432/donnees"
            
            echo "🐘 PostgreSQL development environment loaded"
            echo "Database URL: $DATABASE_URL"
            echo ""
            echo "To start PostgreSQL: nix run .#services"
            echo ""
            echo "PostgreSQL service configuration:"
            echo "  - Database: donnees"
            echo "  - Host: localhost"
            echo "  - Port: 5432"
            echo "  - Default authentication: trust (local development)"
          '';
        };
      };
    };
}
