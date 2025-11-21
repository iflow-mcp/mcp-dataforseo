#!/usr/bin/env node

const { Server } = require("@modelcontextprotocol/sdk/server/index.js");
const { StdioServerTransport } = require("@modelcontextprotocol/sdk/server/stdio.js");
const {
  CallToolRequestSchema,
  ErrorCode,
  ListToolsRequestSchema,
  McpError,
} = require("@modelcontextprotocol/sdk/types.js");
const axios = require('axios');

// Parse config options
let config = {};
try {
  // Check for --config-file option
  const configFileArg = process.argv.find(arg => arg.startsWith('--config-file'));
  if (configFileArg) {
    const configFilePath = configFileArg.split('=')[1] || process.argv[process.argv.indexOf(configFileArg) + 1];
    console.error(`Reading config file: ${configFilePath}`);
    const fs = require('fs');
    const fileContents = fs.readFileSync(configFilePath, 'utf8');
    config = JSON.parse(fileContents);
    console.error(`Loaded config from file: ${configFilePath}`);
  } 
  // Check for direct --config JSON
  else {
    const configArg = process.argv.find(arg => arg.startsWith('--config'));
    if (configArg) {
      let configJson;
      if (configArg.includes('=')) {
        // Handle --config='{...}'
        configJson = configArg.substring(configArg.indexOf('=') + 1);
      } else {
        // Handle --config '{...}'
        const configIndex = process.argv.indexOf(configArg);
        if (configIndex !== -1 && configIndex < process.argv.length - 1) {
          configJson = process.argv[configIndex + 1];
        }
      }
      
      if (configJson) {
        // Clean up the JSON string (handle PowerShell escaping issues)
        configJson = configJson.replace(/^['"]|['"]$/g, ''); // Remove outer quotes if present
        config = JSON.parse(configJson);
        console.error('Loaded config from command line argument');
      }
    }
  }
} catch (error) {
  console.error(`Error parsing config: ${error.message}`);
  console.error('Config argument format should be: --config \'{"username":"user","password":"pass"}\'');
  console.error('Or use a config file with: --config-file config.json');
}

// Configure credentials (from config or environment variables)
const username = config.username || process.env.DATAFORSEO_USERNAME;
const password = config.password || process.env.DATAFORSEO_PASSWORD;

// Print diagnostic info to stderr (won't affect protocol)
if (username) {
  console.error(`Using username: ${username.substring(0, 3)}...${username.substring(username.length - 3)}`);
} else {
  console.error('Username not provided in config or environment variables');
}
if (password) {
  console.error('Password provided (hidden)');
} else {
  console.error('Password not provided in config or environment variables');
}

if (!username || !password) {
  console.error('Error: DataForSEO username and password are required');
  console.error('Provide credentials using one of these methods:');
  console.error('1. Environment variables: DATAFORSEO_USERNAME and DATAFORSEO_PASSWORD');
  console.error('2. Config file: --config-file config.json');
  console.error('3. Direct config: --config \'{"username":"user","password":"pass"}\'');
  process.exit(1);
}

// Initialize API client with basic auth
const apiClient = axios.create({
  baseURL: 'https://api.dataforseo.com/v3',
  auth: {
    username: username,
    password: password
  },
  headers: {
    'Content-Type': 'application/json'
  }
});

class DataForSEOServer {
  constructor() {
    this.server = new Server(
      {
        name: "dataforseo-server",
        version: "0.1.0",
      },
      {
        capabilities: {
          tools: {},
        },
      }
    );

    this.setupToolHandlers();
    
    // Error handling
    this.server.onerror = (error) => console.error("[MCP Error]", error);
    process.on("SIGINT", async () => {
      await this.server.close();
      process.exit(0);
    });
  }

  setupToolHandlers() {
    // List available tools
    this.server.setRequestHandler(ListToolsRequestSchema, async () => {
      return {
        tools: [
          {
            name: "dataforseo_serp",
            description: "Get SERP data from DataForSEO API",
            inputSchema: {
              type: "object",
              properties: {
                keyword: {
                  type: "string",
                  description: "Search keyword"
                },
                location_code: {
                  type: "number",
                  description: "Location code (default: 2840 for USA)"
                },
                language_code: {
                  type: "string", 
                  description: "Language code (default: en)"
                },
                device: {
                  type: "string",
                  description: "Device type (default: desktop)"
                },
                os: {
                  type: "string",
                  description: "Operating system (default: windows)"
                }
              },
              required: ["keyword"]
            }
          },
          {
            name: "dataforseo_keywords_data",
            description: "Get keywords data from DataForSEO API",
            inputSchema: {
              type: "object",
              properties: {
                keywords: {
                  type: "array",
                  items: { type: "string" },
                  description: "List of keywords"
                },
                location_code: {
                  type: "number",
                  description: "Location code (default: 2840 for USA)"
                },
                language_code: {
                  type: "string",
                  description: "Language code (default: en)"
                }
              },
              required: ["keywords"]
            }
          },
          {
            name: "dataforseo_backlinks",
            description: "Get backlinks data from DataForSEO API",
            inputSchema: {
              type: "object",
              properties: {
                target: {
                  type: "string",
                  description: "Target domain or URL"
                },
                limit: {
                  type: "number",
                  description: "Number of results (default: 100)"
                }
              },
              required: ["target"]
            }
          },
          {
            name: "dataforseo_onpage",
            description: "Get on-page analysis from DataForSEO API",
            inputSchema: {
              type: "object",
              properties: {
                url: {
                  type: "string",
                  description: "URL to analyze"
                },
                check_spell: {
                  type: "boolean",
                  description: "Check spelling (default: true)"
                },
                enable_javascript: {
                  type: "boolean",
                  description: "Enable JavaScript (default: true)"
                }
              },
              required: ["url"]
            }
          },
          {
            name: "dataforseo_domain_analytics",
            description: "Get domain analytics from DataForSEO API",
            inputSchema: {
              type: "object",
              properties: {
                domain: {
                  type: "string",
                  description: "Domain to analyze"
                }
              },
              required: ["domain"]
            }
          },
          {
            name: "dataforseo_app_data",
            description: "Get app data from DataForSEO API",
            inputSchema: {
              type: "object",
              properties: {
                app_id: {
                  type: "string",
                  description: "App ID to analyze"
                }
              },
              required: ["app_id"]
            }
          },
          {
            name: "dataforseo_merchant",
            description: "Get merchant data from DataForSEO API",
            inputSchema: {
              type: "object",
              properties: {
                keyword: {
                  type: "string",
                  description: "Search keyword"
                },
                location_code: {
                  type: "number",
                  description: "Location code (default: 2840 for USA)"
                },
                language_code: {
                  type: "string",
                  description: "Language code (default: en)"
                }
              },
              required: ["keyword"]
            }
          },
          {
            name: "dataforseo_business_data",
            description: "Get business data from DataForSEO API",
            inputSchema: {
              type: "object",
              properties: {
                keyword: {
                  type: "string",
                  description: "Search keyword"
                },
                location_code: {
                  type: "number",
                  description: "Location code (default: 2840 for USA)"
                },
                language_code: {
                  type: "string",
                  description: "Language code (default: en)"
                }
              },
              required: ["keyword"]
            }
          }
        ]
      };
    });

    // Handle tool calls
    this.server.setRequestHandler(CallToolRequestSchema, async (request) => {
      const { name, arguments: args } = request.params;

      try {
        switch (name) {
          case "dataforseo_serp": {
            const apiResponse = await apiClient.post('/serp/google/organic/live/advanced', [{
              keyword: args.keyword,
              location_code: args.location_code || 2840,
              language_code: args.language_code || "en",
              device: args.device || "desktop",
              os: args.os || "windows"
            }]);
            
            return {
              content: [
                {
                  type: "text",
                  text: JSON.stringify(apiResponse.data.tasks[0].result, null, 2)
                }
              ]
            };
          }
          
          case "dataforseo_keywords_data": {
            const apiResponse = await apiClient.post('/keywords_data/google/search_volume/live', [{
              keywords: args.keywords,
              location_code: args.location_code || 2840,
              language_code: args.language_code || "en"
            }]);
            
            return {
              content: [
                {
                  type: "text",
                  text: JSON.stringify(apiResponse.data.tasks[0].result, null, 2)
                }
              ]
            };
          }
          
          case "dataforseo_backlinks": {
            const apiResponse = await apiClient.post('/backlinks/summary/live', [{
              target: args.target,
              limit: args.limit || 100
            }]);
            
            return {
              content: [
                {
                  type: "text",
                  text: JSON.stringify(apiResponse.data.tasks[0].result, null, 2)
                }
              ]
            };
          }
          
          case "dataforseo_onpage": {
            const apiResponse = await apiClient.post('/on_page/instant_pages', [{
              url: args.url,
              check_spell: args.check_spell || true,
              enable_javascript: args.enable_javascript || true
            }]);
            
            return {
              content: [
                {
                  type: "text",
                  text: JSON.stringify(apiResponse.data.tasks[0].result, null, 2)
                }
              ]
            };
          }
          
          case "dataforseo_domain_analytics": {
            const apiResponse = await apiClient.post('/domain_analytics/whois/live', [{
              domain: args.domain
            }]);
            
            return {
              content: [
                {
                  type: "text",
                  text: JSON.stringify(apiResponse.data.tasks[0].result, null, 2)
                }
              ]
            };
          }
          
          case "dataforseo_app_data": {
            const apiResponse = await apiClient.post('/app_data/google/app_info/live', [{
              app_id: args.app_id
            }]);
            
            return {
              content: [
                {
                  type: "text",
                  text: JSON.stringify(apiResponse.data.tasks[0].result, null, 2)
                }
              ]
            };
          }
          
          case "dataforseo_merchant": {
            const apiResponse = await apiClient.post('/merchant/google/products/live', [{
              keyword: args.keyword,
              location_code: args.location_code || 2840,
              language_code: args.language_code || "en"
            }]);
            
            return {
              content: [
                {
                  type: "text",
                  text: JSON.stringify(apiResponse.data.tasks[0].result, null, 2)
                }
              ]
            };
          }
          
          case "dataforseo_business_data": {
            const apiResponse = await apiClient.post('/business_data/google/my_business_info/live', [{
              keyword: args.keyword,
              location_code: args.location_code || 2840,
              language_code: args.language_code || "en"
            }]);
            
            return {
              content: [
                {
                  type: "text",
                  text: JSON.stringify(apiResponse.data.tasks[0].result, null, 2)
                }
              ]
            };
          }
          
          default:
            throw new McpError(
              ErrorCode.MethodNotFound,
              `Unknown tool: ${name}`
            );
        }
      } catch (error) {
        if (error instanceof McpError) {
          throw error;
        }
        
        throw new McpError(
          ErrorCode.InternalError,
          `DataForSEO API error: ${error.message}`
        );
      }
    });
  }

  async run() {
    const transport = new StdioServerTransport();
    await this.server.connect(transport);
    console.error("DataForSEO MCP server running on stdio");
  }
}

const server = new DataForSEOServer();
server.run().catch(console.error);