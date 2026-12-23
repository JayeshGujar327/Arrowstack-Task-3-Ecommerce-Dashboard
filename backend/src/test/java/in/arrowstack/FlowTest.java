package in.arrowstack;

import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.jdbc.core.JdbcTemplate;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest(properties={"spring.datasource.url=jdbc:h2:mem:test;MODE=MySQL","spring.datasource.username=sa","spring.datasource.password="})
@AutoConfigureMockMvc
class FlowTest {
    @Autowired MockMvc web;
    @Autowired JdbcTemplate db;
    @Autowired ObjectMapper mapper;
    String login(String email) throws Exception {
        String data=mapper.writeValueAsString(java.util.Map.of("email",email,"password","example-only-123"));
        web.perform(post("/api/register").contentType("application/json").content(data)).andExpect(status().isOk());
        var response=web.perform(post("/api/login").contentType("application/json").content(data))
            .andExpect(status().isOk()).andReturn().getResponse();
        return "Bearer "+mapper.readTree(response.getContentAsString()).get("token").asText();
    }
    @Test void permissions() throws Exception {
        web.perform(get("/api/me")).andExpect(status().isUnauthorized());
        String user=login("user@example.test");
        web.perform(get("/api/me").header("Authorization",user)).andExpect(status().isOk());
        web.perform(get("/api/admin/members").header("Authorization",user)).andExpect(status().isForbidden());
        db.update("UPDATE members SET access_level='ADMIN' WHERE email='user@example.test'");
        String body=mapper.writeValueAsString(java.util.Map.of("email","user@example.test","password","example-only-123"));
        var result=web.perform(post("/api/login").contentType("application/json").content(body)).andReturn();
        String admin="Bearer "+mapper.readTree(result.getResponse().getContentAsString()).get("token").asText();
        web.perform(get("/api/admin/members").header("Authorization",admin)).andExpect(status().isOk());
        String item=mapper.writeValueAsString(java.util.Map.of("title","Sample","status","Pending","amount",100));
        web.perform(post("/api/items").header("Authorization",user).contentType("application/json").content(item)).andExpect(status().isOk());
        String edit=mapper.writeValueAsString(java.util.Map.of("title","Review","status","Paid","amount",12550,"customer","Demo customer","date","2027-01-15"));
        web.perform(put("/api/items/1").header("Authorization",user).contentType("application/json").content(edit)).andExpect(status().isOk());
        web.perform(get("/api/items").header("Authorization",user))
            .andExpect(jsonPath("$[0].title").value("Review"))
            .andExpect(jsonPath("$[0].stage").value("Paid"))
            .andExpect(jsonPath("$[0].amount").value(12550))
            .andExpect(jsonPath("$[0].customer").value("Demo customer"))
            .andExpect(jsonPath("$[0].date").value("2027-01-15"));
        String other=login("other@example.test");
        web.perform(delete("/api/items/1").header("Authorization",other)).andExpect(status().isNotFound());
        web.perform(get("/api/items").header("Authorization",other)).andExpect(content().json("[]"));
        web.perform(delete("/api/items/1").header("Authorization",user)).andExpect(status().isOk());
    }
}
